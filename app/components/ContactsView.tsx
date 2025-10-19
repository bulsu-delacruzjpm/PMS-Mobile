import { Ionicons } from '@expo/vector-icons';
import React, { useState, useRef, useEffect } from 'react';
import { Text, TextInput, TouchableOpacity, View, Alert, Linking, Share, Modal, ScrollView } from 'react-native';
import { apiFetch } from '../_lib/api';
import { useRouter } from 'expo-router';

export type ContactsViewProps = {
  hideTopBanner?: boolean;
  showCloseButton?: boolean;
  onClose?: () => void;
};

const ContactsView = ({ hideTopBanner = false, showCloseButton = false, onClose, }: ContactsViewProps) => {
  const [searchText, setSearchText] = useState('');
  const [foundContact, setFoundContact] = useState<any | null>(null);
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<Array<any>>([]);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [guardUsers, setGuardUsers] = useState<any[]>([]);
  const debounceRef = useRef<any>(null);
  const [showInspect, setShowInspect] = useState(false);
  const [inspectJson, setInspectJson] = useState<string | null>(null);

  const openDialer = (phone: string) => {
    (async () => {
      try {
        const raw = String(phone || '').trim();
        if (!raw) return Alert.alert('Call', 'No phone number provided');
        // allow leading + and digits only
        const normalized = raw.replace(/[^+0-9]/g, '');
        if (!normalized) return Alert.alert('Call', `Phone number seems invalid: ${raw}`);

        const tel = `tel:${normalized}`;
        try {
          // Try to open directly; some platforms report canOpenURL=false incorrectly in Expo.
          await Linking.openURL(tel);
          return;
        } catch (openErr) {
          // Try telprompt as fallback
          try {
            const telprompt = `telprompt:${normalized}`;
            await Linking.openURL(telprompt);
            return;
          } catch (err2) {
            // Final fallback: show number for manual dialing
            Alert.alert('Call', `Cannot open dialer on this device. Please dial manually: ${normalized}`);
            return;
          }
        }
      } catch (e: any) {
        Alert.alert('Call failed', String(e?.message || e));
      }
    })();
  };

  const resolvePhoneFrom = (obj: any): string | null => {
    if (!obj) return null;
    // check common paths
    const candidates: Array<string | undefined> = [];
    const pushIf = (v: any) => { if (v !== undefined && v !== null) candidates.push(String(v)); };
    // direct
    pushIf(obj.contact_number);
    pushIf(obj.contactNumber);
    pushIf(obj.contact);
    pushIf(obj.phone);
    pushIf(obj.phone_number);
    pushIf(obj.mobile);
    pushIf(obj.mobile_number);
    pushIf(obj.contact_no);
    pushIf(obj.owner_contact);
    pushIf(obj.number);
    pushIf(obj.contact_no);
    pushIf(obj.contactNumber);
    // nested user detail shapes
    pushIf(obj.userDetail && obj.userDetail.contact_number);
    pushIf(obj.user_detail && obj.user_detail.contact_number);
    pushIf(obj.user && obj.user.userDetail && obj.user.userDetail.contact_number);
    pushIf(obj.user && obj.user.user_detail && obj.user.user_detail.contact_number);
    pushIf(obj.user && obj.user.contact_number);
    // look for user_details array or plural key used in some APIs
    if (Array.isArray(obj.user_details) && obj.user_details.length > 0) {
      for (const ud of obj.user_details) {
        if (ud && (ud.contact_number || ud.contactNumber || ud.mobile)) pushIf(ud.contact_number ?? ud.contactNumber ?? ud.mobile);
      }
    }
    if (Array.isArray(obj.userDetails) && obj.userDetails.length > 0) {
      for (const ud of obj.userDetails) {
        if (ud && (ud.contact_number || ud.contactNumber || ud.mobile)) pushIf(ud.contact_number ?? ud.contactNumber ?? ud.mobile);
      }
    }
    // if this object has a nested "user" that contains user_details array, prefer entries that match user id
    if (obj.user && Array.isArray(obj.user.user_details) && obj.user.user_details.length > 0) {
      const uid = obj.user.id ?? null;
      for (const ud of obj.user.user_details) {
        if (!ud) continue;
        if (uid && (ud.user_id === uid || ud.userId === uid)) {
          if (ud.contact_number || ud.contactNumber || ud.mobile) pushIf(ud.contact_number ?? ud.contactNumber ?? ud.mobile);
        }
      }
      // fallback: any entry
      for (const ud of obj.user.user_details) {
        if (!ud) continue;
        if (ud.contact_number || ud.contactNumber || ud.mobile) pushIf(ud.contact_number ?? ud.contactNumber ?? ud.mobile);
      }
    }

    for (const c of candidates) {
      if (!c) continue;
      const cleaned = c.trim();
      if (cleaned.length === 0) continue;
      // accept if contains digits
      const normalized = cleaned.replace(/[^+0-9]/g, '');
      if (normalized.length >= 4) return normalized;
    }
    return null;
  };

  // If subject is a user-like object but lacks contact_number, try to pull it from an associated vehicle.user_details
  const enrichSubjectWithContact = (subject: any, vehicle: any) => {
    if (!subject) return subject;
    try {
      if (subject.contact_number) return subject;
      // vehicle may have user_details as object
      const vd = vehicle?.user_details ?? vehicle?.userDetails ?? vehicle?.user_detail ?? null;
      if (vd) {
        // If it's an object with contact_number
        if (typeof vd === 'object' && !Array.isArray(vd) && (vd.contact_number || vd.contactNumber || vd.mobile)) {
          subject.contact_number = vd.contact_number ?? vd.contactNumber ?? vd.mobile;
          return subject;
        }
        // If it's an array, find entry matching user id
        if (Array.isArray(vd) && vd.length > 0) {
          const uid = subject.id ?? null;
          let pick = null;
          if (uid) pick = vd.find((x: any) => x && (x.user_id === uid || x.userId === uid));
          if (!pick) pick = vd[0];
          if (pick && (pick.contact_number || pick.contactNumber || pick.mobile)) {
            subject.contact_number = pick.contact_number ?? pick.contactNumber ?? pick.mobile;
            return subject;
          }
        }
      }
      // Also check vehicle.user && vehicle.user.user_details
      const vd2 = vehicle?.user?.user_details ?? vehicle?.user?.userDetails ?? null;
      if (vd2) {
        if (typeof vd2 === 'object' && !Array.isArray(vd2) && (vd2.contact_number || vd2.contactNumber || vd2.mobile)) {
          subject.contact_number = vd2.contact_number ?? vd2.contactNumber ?? vd2.mobile;
          return subject;
        }
        if (Array.isArray(vd2) && vd2.length > 0) {
          const uid = subject.id ?? null;
          let pick = null;
          if (uid) pick = vd2.find((x: any) => x && (x.user_id === uid || x.userId === uid));
          if (!pick) pick = vd2[0];
          if (pick && (pick.contact_number || pick.contactNumber || pick.mobile)) {
            subject.contact_number = pick.contact_number ?? pick.contactNumber ?? pick.mobile;
            return subject;
          }
        }
      }
    } catch (e) { /* swallow */ }
    return subject;
  };

  const openSms = (phone: string, body?: string) => {
    const normalized = (phone || '').replace(/[^+0-9]/g, '');
    if (!normalized) return Alert.alert('Message', 'No phone number available');
    const encodedBody = body ? `?body=${encodeURIComponent(body)}` : '';
    const url = `sms:${normalized}${encodedBody}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) Linking.openURL(url);
      else Alert.alert('Message', `Cannot open SMS composer for ${phone}`);
    });
  };

  const router = useRouter();

  const openChatWith = async (opts: { phone?: string; userId?: number; name?: string }) => {
    try {
      if (!opts.userId) {
        return Alert.alert('Chat', 'Cannot start in-app chat: selected contact does not have an associated user account.');
      }
      const payload: any = { user_ids: [opts.userId] };

      const res = await apiFetch('/api/conversations', { method: 'POST', body: JSON.stringify(payload) });
      const conv = res?.data ?? res;
      const convId = conv?.id ?? conv?.data?.id ?? conv?.conversation?.id ?? conv?.data?.conversation?.id ?? null;
      if (!convId) {
        console.warn('openChatWith: unexpected conversation response', res);
        return Alert.alert('Chat', 'Failed to start conversation');
      }

      const recipientName = opts.name || opts.phone || 'there';
      const greeting = `Hello, ${recipientName}`;

      try {
        const msgPayload: any = { body: greeting, recipient_id: opts.userId };
        await apiFetch(`/api/conversations/${convId}/message`, { method: 'POST', body: JSON.stringify(msgPayload) });
        if (opts.userId) {
          Alert.alert('Debug', `Stored recipient_id: ${opts.userId} and sent initial message`);
        } else {
          Alert.alert('Debug', `Sent initial message to ${opts.phone || 'recipient'}`);
        }
      } catch (e: any) {
        console.warn('Failed to send initial greeting', e);
        Alert.alert('Warning', 'Failed to send initial greeting. You can still send messages in the chat.');
      }

      if (opts.userId) {
        router.push(`/main-home/chat/${convId}?recipient_id=${opts.userId}`);
      } else {
        router.push(`/main-home/chat/${convId}`);
      }
    } catch (e: any) {
      console.error('openChat error', e);
      Alert.alert('Chat failed', String(e?.message || e));
    }
  };

  const openViber = (phone: string) => {
    const normalized = phone.replace(/[^+0-9]/g, '');
    const encoded = encodeURIComponent(normalized);
    const url = `viber://chat?number=${encoded}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) Linking.openURL(url);
      else Alert.alert('Viber', 'Viber is not installed on this device');
    });
  };

  const loadAdminGuard = async () => {
    try {
      const adminsResp = await apiFetch('/api/users/role/6');
      const guardsResp = await apiFetch('/api/users/role/7');
      const admins = adminsResp?.data ?? adminsResp ?? [];
      const guards = guardsResp?.data ?? guardsResp ?? [];
      // Prefer the contact_number on the same object where we read the name (u.name).
      const normalizeList = (list: any[]) => (Array.isArray(list) ? list.map(u => ({
        ...u,
        contact_number: (u.contact_number ?? (u.user && u.user.contact_number) ?? resolvePhoneFrom(u) ?? null)
      })) : []);

      setAdminUsers(normalizeList(admins));
      setGuardUsers(normalizeList(guards));
    } catch (e) {
      console.warn('Failed to load admin/guard users', e);
      const errObj: any = e as any;
      const status = errObj?.status ?? null;
      if (status === 401) {
        Alert.alert(
          'Authentication required',
          'Please log in to load Admin and Guard contacts.',
          [
            { text: 'Login', onPress: () => router.push('/login') },
            { text: 'Cancel', style: 'cancel' }
          ]
        );
      } else {
        try {
          const body = errObj?.body ?? errObj?.message ?? JSON.stringify(errObj);
          Alert.alert('Load error', `Failed to load Admin/Guard users: ${status ?? 'unknown'} - ${typeof body === 'string' ? body : JSON.stringify(body)}`);
        } catch (ee) {}
      }
      setAdminUsers([]);
      setGuardUsers([]);
    }
  };

  useEffect(() => {
    loadAdminGuard();
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const searchByPlate = async () => {
    const plate = (searchText || '').trim();
    if (!plate) return Alert.alert('Search', 'Please enter a plate number');
    setSearching(true);
    setFoundContact(null);
    try {
      try {
        const resp = await apiFetch(`/api/vehicles/lookup-by-plate/${encodeURIComponent(plate)}`);
        const v = resp?.data ?? resp ?? null;
      if (v) {
        // subject is the person object where name is read from. Prefer v.user, else synth from vehicle owner fields.
        let subject = v.user ?? { name: v.owner_name || v.owner || null, contact_number: v.owner_contact ?? v.contact_number ?? null };
        subject = enrichSubjectWithContact(subject, v);
        // If we have a user id, fetch canonical user details to prefer user_details.contact_number
        let canonicalUser: any = null;
        try {
          if (subject && subject.id) {
            const resp = await apiFetch(`/api/users/${subject.id}`);
            canonicalUser = resp?.data ?? resp ?? null;
          }
        } catch (e) { /* ignore */ }

        const phone = (canonicalUser && (canonicalUser.userDetail?.contact_number ?? canonicalUser.user_detail?.contact_number))
          || (subject && (subject.contact_number ?? resolvePhoneFrom(subject)))
          || resolvePhoneFrom(v)
          || v.owner_contact
          || v.contact_number
          || null;

        setFoundContact({ phone, vehicle: v, user: canonicalUser ?? v.user ?? null, subject: canonicalUser ?? subject, canonicalUser });
        return;
      }
      } catch (err) {}

      try {
        const searchResp = await apiFetch(`/api/vehicles/search?q=${encodeURIComponent(plate)}`);
        const matches = searchResp?.data ?? searchResp ?? [];
        if (Array.isArray(matches) && matches.length > 0) {
          const pick = matches.find((x: any) => String((x.plate_number || x.plate || '')).trim().toLowerCase() === plate.toLowerCase()) || matches[0];
          let subject = pick.user ?? { name: pick.owner_name || pick.owner || null, contact_number: pick.owner_contact ?? pick.contact_number ?? null };
          subject = enrichSubjectWithContact(subject, pick);
          const phone = (subject && (subject.contact_number ?? resolvePhoneFrom(subject))) || resolvePhoneFrom(pick) || pick.owner_contact || pick.contact_number || null;
          setFoundContact({ phone, vehicle: pick, user: pick.user ?? null, subject });
          return;
        }
      } catch (e) {}

      try {
        const uwv = await apiFetch('/api/users-with-vehicles');
        const users = uwv?.data ?? uwv ?? [];
        if (Array.isArray(users) && users.length > 0) {
          for (const u of users) {
            if (Array.isArray(u.vehicles)) {
              const found = u.vehicles.find((vv: any) => String((vv.plate_number || vv.plate || '')).trim().toLowerCase() === plate.toLowerCase());
              if (found) {
                    // u is the user; fetch canonical details to prefer user_details.contact_number
                    let canonicalUser: any = null;
                    try { if (u && u.id) { const resp = await apiFetch(`/api/users/${u.id}`); canonicalUser = resp?.data ?? resp ?? null; } } catch (e) {}
                    let subject = canonicalUser ?? u ?? (u.user ?? null);
                    subject = enrichSubjectWithContact(subject, found);
                    const phone = (canonicalUser && (canonicalUser.userDetail?.contact_number ?? canonicalUser.user_detail?.contact_number))
                      || (subject && (subject.contact_number ?? resolvePhoneFrom(subject)))
                      || resolvePhoneFrom(u)
                      || u.contact_number
                      || null;
                    setFoundContact({ phone, vehicle: found, user: canonicalUser ?? u, subject, canonicalUser });
                    return;
                  }
            }
          }
        }
      } catch (e) {}

      Alert.alert('Not found', 'No vehicle or owner found for that plate');
    } catch (e: any) {
      Alert.alert('Search failed', String(e?.message || e));
    } finally {
      setSearching(false);
    }
  };

  const fetchSuggestions = async (q: string) => {
    if (!q || q.trim().length < 2) { setSuggestions([]); return; }
    try {
      const resp = await apiFetch(`/api/vehicles/search?q=${encodeURIComponent(q)}`);
      const matches = resp?.data ?? resp ?? [];
      setSuggestions(Array.isArray(matches) ? matches : []);
    } catch (e) {
      setSuggestions([]);
    }
  };

  const onChangeSearch = (text: string) => {
    setSearchText(text);
    setFoundContact(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(text), 300);
  };

  const pickSuggestion = (item: any) => {
    const plate = item.plate_number || item.plate || '';
  (async () => {
    let subject = item.user ?? { name: item.owner_name || item.owner || null, contact_number: item.owner_contact ?? item.contact_number ?? null };
    subject = enrichSubjectWithContact(subject, item);
    // fetch canonical user if possible
    let canonicalUser: any = null;
    try { if (subject && subject.id) { const resp = await apiFetch(`/api/users/${subject.id}`); canonicalUser = resp?.data ?? resp ?? null; } } catch (e) { /* ignore */ }
    const phone = (canonicalUser && (canonicalUser.userDetail?.contact_number ?? canonicalUser.user_detail?.contact_number))
      || (subject && (subject.contact_number ?? resolvePhoneFrom(subject)))
      || resolvePhoneFrom(item)
      || item.owner_contact
      || item.contact_number
      || null;
    setFoundContact({ phone, vehicle: item, user: canonicalUser ?? item.user ?? null, subject: canonicalUser ?? subject, canonicalUser });
  })();
    setSearchText(plate);
    setSuggestions([]);
  };

  const handleClose = () => {
    try {
      if (onClose) onClose();
      else router.back();
    } catch (e) {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#F5F4F4' }}>
      {!hideTopBanner && <View style={{ backgroundColor: '#D32F2F', height: 140 }} />}
      {!hideTopBanner && (
        <Text style={{ color: 'white', fontSize: 24, fontWeight: '700', textAlign: 'center', marginTop: -48 }}>Contact the Driver</Text>
      )}

      <View style={{ padding: 16, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8 }}>
            <TouchableOpacity onPress={() => {
            try {
              // Open modal with full JSON so it's easy to copy/share. Include current foundContact and suggestions.
              const payload = { admin: adminUsers || [], guard: guardUsers || [], foundContact: foundContact || null, suggestions: suggestions || [] };
              setInspectJson(JSON.stringify(payload, null, 2));
              setShowInspect(true);
            } catch (e) { Alert.alert('Inspect failed', String(e)); }
          }} style={{ padding: 8, backgroundColor: '#eee', borderRadius: 6 }}>
            <Text style={{ fontSize: 12 }}>Inspect data</Text>
          </TouchableOpacity>
        </View>

        {/* Inspect modal - shows full JSON and allows sharing */}
        <Modal visible={showInspect} animationType="slide" onRequestClose={() => setShowInspect(false)}>
          <View style={{ flex: 1, padding: 12, backgroundColor: '#fff' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700' }}>Inspect API Data</Text>
              <View style={{ flexDirection: 'row' }}>
                <TouchableOpacity onPress={() => { try { Share.share({ message: inspectJson || '' }); } catch (e) { Alert.alert('Share failed', String(e)); } }} style={{ padding: 8, backgroundColor: '#eee', borderRadius: 6, marginRight: 8 }}>
                  <Text>Share</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setShowInspect(false)} style={{ padding: 8, backgroundColor: '#ddd', borderRadius: 6 }}>
                  <Text>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
            <ScrollView style={{ flex: 1, backgroundColor: '#fafafa', borderRadius: 6, padding: 8 }}>
              <Text selectable style={{ fontFamily: 'monospace' }}>{inspectJson || 'No data'}</Text>
            </ScrollView>
          </View>
        </Modal>
        {showCloseButton && (
          <View style={{ position: 'absolute', right: 16, top: 8, zIndex: 10 }}>
            <TouchableOpacity onPress={handleClose} style={{ padding: 8 }}>
              <Text style={{ color: '#fff' }}>Close</Text>
            </TouchableOpacity>
          </View>
        )}
        <View style={{ backgroundColor: '#fff', borderColor: '#CFCFCF', borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
          <Ionicons name="search" size={20} color="#999" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search for car plate no."
            style={{ flex: 1, color: '#000' }}
            value={searchText}
            onChangeText={onChangeSearch}
            placeholderTextColor="#999"
            autoCapitalize="characters"
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={() => setSearchText('')} style={{ padding: 6 }}>
              <Ionicons name="close" size={18} color="#999" />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity onPress={searchByPlate} style={{ backgroundColor: '#C34C4D', padding: 12, borderRadius: 8, marginTop: 12 }}>
          <Text style={{ color: 'white', textAlign: 'center' }}>{searching ? 'Searching...' : 'Find by plate'}</Text>
        </TouchableOpacity>

        <View style={{ marginTop: 16 }}>
          {foundContact ? (
            <View style={{ backgroundColor: '#fff', padding: 12, borderRadius: 8 }}>
              <Text style={{ fontWeight: '700' }}>Contact</Text>
                  {foundContact.user ? (
                    <>
              <Text>Name: {(foundContact.subject?.name ?? foundContact.user?.name) || foundContact.user?.username}</Text>
              <Text>Phone: {foundContact.subject?.contact_number ?? resolvePhoneFrom(foundContact.subject) ?? foundContact.phone ?? 'Not available'}</Text>
                    </>
                  ) : (
                    <>
                      <Text>Phone: {foundContact.subject?.contact_number ?? foundContact.vehicle?.owner_contact ?? resolvePhoneFrom(foundContact) ?? foundContact.phone ?? 'Not available'}</Text>
                      {foundContact.vehicle ? <Text>Plate: {foundContact.vehicle.plate_number || foundContact.vehicle.plate}</Text> : null}
                    </>
                  )}
            
              <View style={{ flexDirection: 'row', marginTop: 8 }}>
                <TouchableOpacity onPress={() => {
                  const p = foundContact.subject?.contact_number ?? resolvePhoneFrom(foundContact.subject) ?? foundContact.phone ?? resolvePhoneFrom(foundContact);
                  return p ? openDialer(p) : Alert.alert('Call', 'No phone available');
                }} style={{ backgroundColor: '#06b', padding: 10, borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                  <Ionicons name="call" size={20} color="white" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => ((foundContact.user?.id || foundContact.subject?.id) ? openChatWith({ userId: foundContact.user?.id ?? foundContact.subject?.id, name: foundContact.subject?.name ?? foundContact.user?.name ?? foundContact.vehicle?.owner_name }) : Alert.alert('Message', 'Selected contact has no user account for in-app chat'))} style={{ backgroundColor: '#388e3c', padding: 10, borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                  <Ionicons name="chatbubble" size={18} color="white" />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <Text style={{ color: '#666' }}>No contact selected</Text>
          )}
        </View>

        <View style={{ marginTop: 18 }}>
          <Text style={{ fontWeight: '700', marginBottom: 8 }}>Admin</Text>
          <View style={{ backgroundColor: '#fff', padding: 12, borderRadius: 8 }}>
            {adminUsers.length === 0 ? <Text style={{ color: '#666' }}>No admins configured</Text> : adminUsers.map((u: any) => (
              <View key={u.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <View>
                  <Text style={{ fontWeight: '600' }}>{u.name}</Text>
                  <Text>{resolvePhoneFrom(u) || u.contact_number || u.email || 'No phone'}</Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <TouchableOpacity onPress={() => {
                    const p = resolvePhoneFrom(u) || u.contact_number;
                    return p ? openDialer(p) : Alert.alert('Call', 'No phone available');
                  }} style={{ padding: 10, backgroundColor: '#06b', borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="call" size={20} color="white" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => (u.id ? openChatWith({ userId: u.id, name: u.name }) : Alert.alert('Message', 'No user id'))} style={{ padding: 10, backgroundColor: '#388e3c', borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="chatbubble" size={18} color="white" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>

          <Text style={{ fontWeight: '700', marginTop: 12, marginBottom: 8 }}>Guard</Text>
          <View style={{ backgroundColor: '#fff', padding: 12, borderRadius: 8 }}>
            {guardUsers.length === 0 ? <Text style={{ color: '#666' }}>No guards configured</Text> : guardUsers.map((u: any) => (
              <View key={u.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <View>
                  <Text style={{ fontWeight: '600' }}>{u.name}</Text>
                  <Text>{resolvePhoneFrom(u) || u.contact_number || u.email || 'No phone'}</Text>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <TouchableOpacity onPress={() => {
                    const p = resolvePhoneFrom(u) || u.contact_number;
                    return p ? openDialer(p) : Alert.alert('Call', 'No phone available');
                  }} style={{ padding: 10, backgroundColor: '#06b', borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="call" size={20} color="white" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => (u.id ? openChatWith({ userId: u.id, name: u.name }) : Alert.alert('Message', 'No user id'))} style={{ padding: 10, backgroundColor: '#388e3c', borderRadius: 20, marginRight: 8, width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="chatbubble" size={18} color="white" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
};

export default ContactsView;
