import { useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Alert, Button, FlatList, Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
// Use expo-camera directly for now. We built a native debug APK so the native module should be
// available; a static import simplifies behavior and ensures the Camera component is present.
// Do not import expo-camera at module top-level. We'll dynamically import it
// after mount to avoid creating promises during render which can trigger
// the "suspended by an uncached promise" runtime warnings in the new
// client component model used by expo-router.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { apiFetch, isRole } from '../_lib/api';
import { Card, Header, PrimaryButton } from '../components/ui';

export default function GuardScanScreen() {
  const [hasPermission, setHasPermission] = React.useState<boolean | null>(null);
  const [scanned, setScanned] = React.useState(false);
  const [scanMode, setScanMode] = React.useState<'assign'|'exit'>('assign');
  const [loading, setLoading] = React.useState(false);
  const [CameraModule, setCameraModule] = React.useState<any>(null);
  const [cameraLoading, setCameraLoading] = React.useState<boolean>(false);
  const [showCamera, setShowCamera] = React.useState<boolean>(false);
  const [user, setUser] = React.useState<any>(null);
  const [selectedVehicle, setSelectedVehicle] = React.useState<any>(null);
  const [showVehiclePicker, setShowVehiclePicker] = React.useState<boolean>(false);
  const [slots, setSlots] = React.useState<any[]>([]);
  const [lastLayoutId, setLastLayoutId] = React.useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = React.useState<any>(null);
  const [layouts, setLayouts] = React.useState<any[]>([]);
  const [layoutsLoading, setLayoutsLoading] = React.useState<boolean>(false);
  // Store the token extracted from the last successful QR verify; used when creating assignments
  const [scannedToken, setScannedToken] = React.useState<string | null>(null);
  const [selectedLayoutId, setSelectedLayoutId] = React.useState<number | null>(null);
  const [confirmVisible, setConfirmVisible] = React.useState(false);
  const [errorDetail, setErrorDetail] = React.useState<string | null>(null);
  const processingRef = React.useRef<boolean>(false);
  const lastScannedDataRef = React.useRef<string | null>(null);
  const lastScanTimeRef = React.useRef<number>(0);
  const [debugLog, setDebugLog] = React.useState<string[]>([]);
  const [autoAssignStatus, setAutoAssignStatus] = React.useState<string | null>(null);
  const [autoAssignInProgress, setAutoAssignInProgress] = React.useState<boolean>(false);
  const autoAssignAbortRef = React.useRef<boolean>(false);
  const router = useRouter();

  // Request camera/barcode permissions on-demand. Import expo-camera here
  // so any async initialization runs outside of the render path.
  const requestPermissions = React.useCallback(async () => {
    // debug trace
    // eslint-disable-next-line no-console
    console.warn('[GuardScan] requestPermissions called');
    try {
      setCameraLoading(true);
      // load module if not already loaded
      let mod = CameraModule;
      if (!mod) {
        try {
          // dynamic import - runs only when user asks
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          mod = await import('expo-camera');
          setCameraModule(mod);
          // eslint-disable-next-line no-console
          console.warn('[GuardScan] expo-camera module loaded (deferred)');
        } catch (e) {
          // eslint-disable-next-line no-console
          console.warn('[GuardScan] failed to load expo-camera (deferred)', e);
        }
      }

      // Try to find the permission API in a few possible shapes. Some
      // builds expose the method at module.requestCameraPermissionsAsync,
      // others under module.default, or module.Camera. If not found, fall
      // back to expo-image-picker's requestCameraPermissionsAsync which
      // also asks camera permission.
      const Cam = (mod || CameraModule) as any;
      let fn: any = null;
      if (Cam && typeof Cam.requestCameraPermissionsAsync === 'function') {
        fn = Cam.requestCameraPermissionsAsync.bind(Cam);
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] using CameraModule.requestCameraPermissionsAsync');
      } else if (Cam && Cam.default && typeof Cam.default.requestCameraPermissionsAsync === 'function') {
        fn = Cam.default.requestCameraPermissionsAsync.bind(Cam.default);
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] using CameraModule.default.requestCameraPermissionsAsync');
      } else if (Cam && Cam.Camera && typeof Cam.Camera.requestCameraPermissionsAsync === 'function') {
        fn = Cam.Camera.requestCameraPermissionsAsync.bind(Cam.Camera);
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] using CameraModule.Camera.requestCameraPermissionsAsync');
      } else if (ImagePicker && typeof ImagePicker.requestCameraPermissionsAsync === 'function') {
        fn = ImagePicker.requestCameraPermissionsAsync.bind(ImagePicker);
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] falling back to ImagePicker.requestCameraPermissionsAsync');
      }

      if (!fn) {
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] no camera permission API available');
        setHasPermission(false);
        return false;
      }
      const r = await fn();
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] requestPermissions result', r);
      const granted = Boolean(r?.status === 'granted' || r?.granted === true);
      setHasPermission(granted);
      return granted;
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('Camera permission request failed', err);
      setHasPermission(false);
      return false;
    } finally {
      setCameraLoading(false);
    }
  }, [CameraModule]);


  // Only enable showing the Camera component after mount and after the module
  // is loaded and permission is granted. We set showCamera inside a useEffect
  // to ensure the Camera component is mounted outside of the initial render
  // pass to avoid any promise creation during render.
  React.useEffect(() => {
    if (!cameraLoading && CameraModule && hasPermission) {
      // schedule to show camera after current render frame
      const t = setTimeout(() => setShowCamera(true), 0);
      return () => clearTimeout(t);
    }
    setShowCamera(false);
    return undefined;
  }, [cameraLoading, CameraModule, hasPermission]);

  // Log module and permission state changes (avoid logging each render)
  React.useEffect(() => {
    // eslint-disable-next-line no-console
    console.warn('[GuardScan] camera state:', { cameraLoading, moduleLoaded: !!CameraModule, hasPermission, showCamera });
    if (CameraModule) {
      try {
        const keys = Object.keys(CameraModule);
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] CameraModule keys:', keys.join(', '));
        // if there's a nested Camera export, show its keys too
        const nested = (CameraModule as any).Camera || (CameraModule as any).default || null;
        if (nested) {
          // eslint-disable-next-line no-console
          console.warn('[GuardScan] Camera export keys:', Object.keys(nested).join(', '));
        }
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] failed to inspect CameraModule', e);
      }
    }
  }, [cameraLoading, CameraModule, hasPermission, showCamera]);

  // Do NOT request permissions automatically during render/mount. Creating
  // promises during render or inside certain client components can trigger
  // React "suspended by an uncached promise" warnings in the app router.
  // Instead, request permissions only in response to an explicit user action.

  // ensure only guard role can access scanner
  React.useEffect(() => {
    (async () => {
      try {
  const profile = await apiFetch('/api/settings/profile');
        // Allow either role name 'Guard' or numeric role id 7
        if (!(isRole(profile, 'Guard') || isRole(profile, 7))) {
          Alert.alert('Access denied', 'Scanner is available to guard users only');
          setHasPermission(false);
        }
      } catch (e) {
        // ignore and let camera permission flow decide
      }
    })();
  }, []);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    // prevent re-entrancy - camera can fire multiple scans while we're processing
    if (processingRef.current) {
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] scan event ignored, already processing');
      return;
    }
    processingRef.current = true;
    // dedupe identical scans for a short cooldown to avoid flooding the server
    try {
      const now = Date.now();
      if (lastScannedDataRef.current && lastScannedDataRef.current === data && (now - (lastScanTimeRef.current || 0)) < 5000) {
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] duplicate scan ignored (cooldown)');
        processingRef.current = false;
        return;
      }
      lastScannedDataRef.current = data;
      lastScanTimeRef.current = now;
    } catch (e) {
      // ignore
    }

    // immediately mark scanned and hide the camera to stop further events
    try { setScanned(true); } catch (e) { /* ignore */ }
    try { setShowCamera(false); } catch (e) { /* ignore */ }
    setLoading(true);
    try {
      // data is expected to be the token payload
      // call verify endpoint via apiFetch (which includes auth token when present)
      // Log the token briefly for debug (do NOT include sensitive info in persistent logs)
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] verifying token', { tokenPreview: String(data).slice(0, 64) });
  const json = await apiFetch('/api/verify-qr', { method: 'POST', body: JSON.stringify({ token: data }) });
  // normalize response to find user and payload
  const u = (json && json.data && json.data.user) ? json.data.user : (json && json.user) ? json.user : (json && json.data) ? json.data : null;
  const payload = (json && json.data && json.data.payload) ? json.data.payload : (json && json.payload) ? json.payload : null;
  // Resolve scanned token for use when creating assignments
  try {
    let resolvedToken: string | null = null;
    if (payload && typeof payload === 'object') {
      if (payload.token) resolvedToken = String(payload.token);
      else if (payload.t) resolvedToken = String(payload.t);
    }
    if (!resolvedToken && json && json.token) resolvedToken = String(json.token);
    if (!resolvedToken) {
      const m = String(data).match(/\b[0-9a-f]{64}\b/i);
      if (m) resolvedToken = m[0];
    }
    if (resolvedToken) setScannedToken(resolvedToken);
    else setScannedToken(null);
  } catch (e) { setScannedToken(null); }

  // Attach richer user details and vehicles for the scanned user.
  // We use /api/users-with-vehicles only to try to obtain a vehicles list quickly,
  // but always fetch the canonical user record `/api/users/{id}` to populate
  // authoritative `userDetail` fields (department, IDs, contact).
  if (u && u.id) {
    let vehiclesFromList: any[] | null = null;
    try {
      const uwv = await apiFetch('/api/users-with-vehicles');
      const all = uwv?.data || uwv || [];
      const found = (all || []).find((x: any) => Number(x.id) === Number(u.id));
      if (found) {
        vehiclesFromList = found.vehicles || [];
        u.role = found.role || u.role || null;
      }
    } catch (e) {
      // non-fatal: we'll still fetch canonical user record below
      console.warn('[GuardScan] users-with-vehicles fetch failed (non-fatal)', e);
    }

    try {
      const single = await apiFetch(`/api/users/${u.id}`);
      const singleUser = single?.data || single || null;
      if (singleUser) {
        u.userDetail = u.userDetail || {};
        const ud = singleUser.userDetail || singleUser.user_detail || null;
        if (ud) {
          u.userDetail.department = ud.department ?? u.userDetail.department ?? null;
          u.userDetail.contact_number = ud.contact_number ?? u.userDetail.contact_number ?? null;
          u.userDetail.student_no = ud.student_no ?? u.userDetail.student_no ?? null;
          u.userDetail.faculty_id = ud.faculty_id ?? u.userDetail.faculty_id ?? null;
          u.userDetail.employee_id = ud.employee_id ?? u.userDetail.employee_id ?? null;
          u.userDetail.plate_number = ud.plate_number ?? u.userDetail.plate_number ?? null;
        }
        u.vehicles = vehiclesFromList ?? (singleUser.vehicles || u.vehicles || []);
      } else if (vehiclesFromList) {
        u.vehicles = vehiclesFromList;
      }
    } catch (e) {
      console.warn('[GuardScan] failed to fetch canonical user for userDetail', e);
      if (vehiclesFromList) u.vehicles = vehiclesFromList;
    }
  }
  setUser(u);
  setScannedToken(data); // Store the scanned token for assignment use

      // If in exit mode, call end-by-vehicle and return early
      if (scanMode === 'exit') {
        try {
          // prefer vehicle plate if available in payload/user
          const vehiclePlate = payload?.plate || (u && (u.vehicles && u.vehicles[0] && (u.vehicles[0].plate_number || u.vehicles[0].plate))) || (u && u.userDetail && u.userDetail.plate_number) || null;
          const body: any = {};
          if (vehiclePlate) body.vehicle_plate = vehiclePlate;
          else if (u && u.id) body.user_id = u.id;
          const res = await apiFetch('/api/parking-assignments/end-by-vehicle', { method: 'POST', body: JSON.stringify(body) });
          Alert.alert('Exit scanned', res?.message || 'Parking assignment ended');
          // reset scanner
          setUser(null); setScanned(false); setShowCamera(true);
          processingRef.current = false;
          setLoading(false);
          return;
        } catch (e:any) {
          console.warn('[GuardScan] exit-by-vehicle failed', e);
          Alert.alert('Exit failed', String(e?.message || JSON.stringify(e) || e));
          setScanned(false);
          setShowCamera(true);
          setLoading(false);
          processingRef.current = false;
          return;
        }
      }

      // Quick checks
      const fromPending = (u?.userDetail?.from_pending ?? u?.from_pending ?? payload?.from_pending ?? false);
      if (fromPending) {
        Alert.alert('User Pending', 'This user is pending approval and cannot be assigned a slot.');
        setLoading(false);
        return;
      }

      // mark scanned so camera hides; next show vehicle selection (if multiple)
      setScanned(true);
      // if multiple vehicles exist for this user, show picker; otherwise proceed to load layouts
      try {
        if (u?.vehicles && u.vehicles.length > 1) {
          setShowVehiclePicker(true);
        } else {
          await loadLayouts();
        }
      } catch (e) {
        console.warn('[GuardScan] loadLayouts error', e);
      }

  } catch (err: any) {
      // apiFetch throws a plain object {status, body} for non-2xx responses.
      // Network failures and other errors may throw Error instances. Normalize
      // and log everything so we can diagnose the root cause.
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] verify-qr failed', err);
      let msg = 'Unexpected error';
      try {
        if (!err) msg = 'Unknown error';
        else if (typeof err === 'string') msg = err;
        else if (err.message) msg = err.message;
        else if (err.status) msg = `HTTP ${err.status}: ${JSON.stringify(err.body)}`;
        else msg = JSON.stringify(err);
      } catch (e) {
        msg = 'Error formatting error message';
      }
  Alert.alert('Error', msg);
  // allow immediate re-scan after an error
      try { setScanned(false); } catch (e) { /* ignore */ }
      // allow re-showing the camera for retry after a short delay
      try {
        setTimeout(() => {
          lastScannedDataRef.current = null;
          setShowCamera(true);
        }, 800);
      } catch (e) { /* ignore */ }
    } finally {
      setLoading(false);
      processingRef.current = false;
    }
  };

  // Attempt to assign the given slot in a silent/programmatic way and return success/failure.
  const attemptAssign = async (slot: any) => {
    if (!slot || !user) return { success: false, error: 'missing slot or user' };
    if (processingRef.current) return { success: false, error: 'busy' };
    processingRef.current = true;
    try {
      // build request body similar to assignToSlot/doAssign
      const roleNameFromObj = (user && user.role && typeof user.role === 'object' && (user.role.name || user.role.display_name)) ? (user.role.name || user.role.display_name) : null;
      const roleNameRaw = roleNameFromObj || (user?.role && typeof user.role === 'string' ? user.role : null) || null;
      const roleIdLocal = (user && user.role && typeof user.role === 'object' && user.role.id) ? Number(user.role.id) : (user?.role_id ? Number(user.role_id) : (user?.userDetail?.role_id ? Number(user.userDetail.role_id) : null));
      const roleMapLocal: Record<number, string> = { 3: 'student', 4: 'faculty', 5: 'employee', 6: 'admin', 7: 'guard' };
      const roleNameResolvedLocal = roleNameRaw ? String(roleNameRaw) : (roleIdLocal ? (roleMapLocal[roleIdLocal] || 'guest') : 'guest');
      const assignee_type_local = roleNameResolvedLocal ? roleNameResolvedLocal.toLowerCase() : 'guest';
      const rawVehicleTypeForAssign = (selectedVehicle && selectedVehicle.vehicle_type) ? selectedVehicle.vehicle_type : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].vehicle_type : user.userDetail?.vehicle_type;
      let vehicle_type_for_assign = String(rawVehicleTypeForAssign ?? 'car').toLowerCase();
      if (/suv|sedan|van|truck|auto|vehicle/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'car';
      if (/motor|moto|bike|biker/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'motorcycle';
      if (/bicycle|cycle|pushbike/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'bicycle';
      let vehicle_color_for_assign = (selectedVehicle && (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour)) ? (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour) : (user.userDetail && (user.userDetail.vehicle_color || user.userDetail.color)) ? (user.userDetail.vehicle_color || user.userDetail.color) : 'unknown';
      if ((!vehicle_color_for_assign || vehicle_color_for_assign === 'unknown' || vehicle_color_for_assign === '') && user?.id) {
        try {
          const vs = await apiFetch(`/api/vehicles?user=${user.id}`);
          const vehiclesFromApi = vs?.data || vs || [];
          if (Array.isArray(vehiclesFromApi) && vehiclesFromApi.length > 0) {
            const plate = (selectedVehicle && (selectedVehicle.plate_number || selectedVehicle.plate)) || (user.vehicles && user.vehicles[0] && (user.vehicles[0].plate_number || user.vehicles[0].plate)) || user.userDetail?.plate_number;
            let found = null;
            if (plate) {
              found = vehiclesFromApi.find((x:any) => String((x.plate_number || x.plate || '')).trim().toLowerCase() === String(plate).trim().toLowerCase());
            }
            if (!found) found = vehiclesFromApi[0];
            if (found) vehicle_color_for_assign = found.vehicle_color || found.color || found.colour || vehicle_color_for_assign || 'unknown';
          }
        } catch (e) {
          // ignore enrichment failures
        }
      }
      let faculty_position_local = user.userDetail?.position || user.userDetail?.faculty_position || null;
      const _now = new Date();
      const pad = (n:number) => String(n).padStart(2, '0');
      const nowSql = `${_now.getFullYear()}-${pad(_now.getMonth()+1)}-${pad(_now.getDate())} ${pad(_now.getHours())}:${pad(_now.getMinutes())}:${pad(_now.getSeconds())}`;
      const body: any = {
        parking_slot_id: slot.id,
        user_id: user.id,
        vehicle_plate: (selectedVehicle && selectedVehicle.plate_number) ? selectedVehicle.plate_number : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].plate_number : user.userDetail?.plate_number,
        vehicle_type: vehicle_type_for_assign,
        vehicle_color: vehicle_color_for_assign,
        start_time: nowSql,
        end_time: null,
        faculty_position: faculty_position_local,
        assignment_type: 'assign',
        purpose: 'parking',
        assignee_type: assignee_type_local
      };
      if (assignee_type_local === 'faculty' || assignee_type_local === 'employee') {
        body.faculty_name = user.userDetail?.name || user.name || null;
        faculty_position_local = faculty_position_local || user.userDetail?.position || null;
        body.faculty_position = faculty_position_local;
        body.guest_name = null;
      } else {
        body.guest_name = user.userDetail?.name || user.name || null;
        body.faculty_name = null;
      }
      // perform assignment call
      try {
        if (scannedToken) body.scan_token = scannedToken;
        const json = await apiFetch('/api/parking-assignments', { method: 'POST', body: JSON.stringify(body) });
        return { success: true, json };
      } catch (err:any) {
        return { success: false, error: err };
      }
    } finally { processingRef.current = false; }
  };

  // load layouts helper
  const loadLayouts = async () => {
    setLayoutsLoading(true);
    try {
      const layoutsResp = await apiFetch('/api/parking-layouts');
      const layoutsData = layoutsResp?.data || layoutsResp || [];
      const normalized = (layoutsData || []).map((l: any) => ({ id: l.id, name: l.name || `Layout ${l.id}`, parking_slots: l.parking_slots || (l.layout_data && l.layout_data.parking_slots) || [] }));
      setLayouts(normalized);
      setDebugLog((s) => [...s.slice(-20), `loaded_layouts=${normalized.length}`]);
    } catch (e:any) {
      console.warn('[GuardScan] failed to load layouts', e);
      Alert.alert('Error', 'Failed to load parking layouts');
    } finally {
      setLayoutsLoading(false);
    }
  };

  const refreshSlots = async () => {
    if (!lastLayoutId) return Alert.alert('No layout', 'No layout context available to refresh slots.');
    setLoading(true);
    try {
      let slotsJson: any = [];
      try { slotsJson = await apiFetch(`/api/parking-assignments/by-layout/${lastLayoutId}`); } catch (e) { /* ignore */ }
      let parkingSlotsResp: any = [];
      try { parkingSlotsResp = await apiFetch(`/api/parking-slots?layout=${lastLayoutId}`); } catch (e) { /* ignore */ }
      // unwrap .data if apiFetch returned an object wrapper
      let parkingSlots: any[] = parkingSlotsResp?.data || parkingSlotsResp || [];
      const slotsArrayFromAssignments = (slotsJson?.data || slotsJson || []);
      if ((parkingSlots || []).length === 0 && Array.isArray(slotsArrayFromAssignments)) {
        parkingSlots = slotsArrayFromAssignments.map((a: any) => a.parking_slot).filter(Boolean);
      }
      // normalize slots (match parking-assignment page normalization)
      const normalize = (s: any) => ({
        id: s.id,
        position_x: s.position_x ?? s.x_coordinate ?? s.x ?? 0,
        position_y: s.position_y ?? s.y_coordinate ?? s.y ?? 0,
        width: s.width ?? 60,
        height: s.height ?? 120,
        rotation: s.rotation ?? (s.metadata && s.metadata.rotation) ?? 0,
        space_number: s.space_number ?? (s.metadata && s.metadata.name) ?? `#${s.id}`,
        space_type: s.space_type ?? (s.metadata && s.metadata.type) ?? 'standard',
        space_status: s.space_status ?? (s.metadata && s.metadata.status) ?? 'available',
        metadata: s.metadata ?? {}
      });
  const normalizedSlots = (parkingSlots || []).map(normalize);
      // Derive vehicle type robustly. Prefer explicit vehicle record, then userDetail.vehicle_type,
      // then infer 'car' when a plate number exists. Default to 'car' if still unknown to match server behavior.
  const rawVehicleType = (selectedVehicle && selectedVehicle.vehicle_type) ? selectedVehicle.vehicle_type : (user?.vehicles?.length ? (user.vehicles[0]?.vehicle_type || user.userDetail?.vehicle_type) : (user?.userDetail?.vehicle_type ?? (user?.userDetail?.plate_number ? 'Car' : undefined)));
  let vehicleTypeNorm = String(rawVehicleType ?? 'car').toLowerCase();
  // map common variants to server-expected canonical types
  if (/suv|sedan|van|truck|auto|vehicle/.test(vehicleTypeNorm)) vehicleTypeNorm = 'car';
  if (/motor|moto|bike|biker/.test(vehicleTypeNorm)) vehicleTypeNorm = 'motorcycle';
  if (/bicycle|cycle|pushbike/.test(vehicleTypeNorm)) vehicleTypeNorm = 'bicycle';
      // Normalize slot fields too
      const candidates = normalizedSlots.filter(s => {
        if (!s) return false;
        const status = String(s.space_status ?? (s.metadata && s.metadata.status) ?? '').toLowerCase();
        if (status !== 'available') return false;
        const slotType = String(s.space_type ?? (s.metadata && s.metadata.type) ?? '').toLowerCase();
        // compatibility rules: compact -> motorcycle|bicycle; standard -> car; unknown slotType accept any
        if (slotType === 'compact') return ['motorcycle', 'bicycle'].includes(vehicleTypeNorm);
        if (slotType === 'standard') return vehicleTypeNorm === 'car';
        return true;
      });
      // debug vehicle type information (also emit to console for immediate logs)
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] refreshSlots vehicleType', { vehicleTypeNorm, rawVehicleType, sampleSlot: normalizedSlots[0] });
      setDebugLog((s) => [...s.slice(-20), `vehicleType=${vehicleTypeNorm} raw=${String(rawVehicleType)}`]);
      // If strict filtering yields nothing but available slots exist, fallback to any available slots
      if ((candidates || []).length === 0) {
        const availableFallback = normalizedSlots.filter(s => String(s.space_status ?? (s.metadata && s.metadata.status) ?? '').toLowerCase() === 'available');
        if (availableFallback.length > 0) {
          // eslint-disable-next-line no-console
          console.warn('[GuardScan] candidate filter produced 0 results; falling back to any available slots', { availableFallbackLength: availableFallback.length });
          setDebugLog((s) => [...s.slice(-20), `fallback_any_available=${availableFallback.length}`]);
          setSlots(availableFallback);
          if (availableFallback.length > 0) setSelectedSlot(availableFallback[0]);
          setLoading(false);
          processingRef.current = false;
          return;
        }
      }
    // debug traces to understand why slots may not appear
    // eslint-disable-next-line no-console
    console.warn('[GuardScan] refreshSlots', { layout: lastLayoutId, parkingSlotsLength: parkingSlots.length, normalizedSlotsLength: normalizedSlots.length, candidatesLength: candidates.length, sample: normalizedSlots[0] });
    setDebugLog((s) => [...s.slice(-20), `refresh layout=${lastLayoutId} candidates=${candidates.length}`]);
    setSlots(candidates || []);
      if (candidates && candidates.length > 0) setSelectedSlot(candidates[0]);
    } catch (e:any) {
      console.warn('[GuardScan] refreshSlots failed', e);
      Alert.alert('Error', 'Failed to refresh slots');
    } finally { setLoading(false); }
  };

  const selectLayout = async (layoutId: number) => {
    setSelectedLayoutId(layoutId);
    setLoading(true);
    setDebugLog((s) => [...s.slice(-20), `selected_layout=${layoutId}`]);
    try {
      setLastLayoutId(layoutId);
      let slotsJson: any = [];
      // Prefer layout's embedded parking_slots if available
      let parkingSlots: any[] = [];
      try {
        const layoutResp = await apiFetch(`/api/parking-layouts/${layoutId}`);
        const layoutData = layoutResp?.data || layoutResp || null;
        if (layoutData && (layoutData.parking_slots || (layoutData.layout_data && layoutData.layout_data.parking_slots))) {
          parkingSlots = layoutData.parking_slots || (layoutData.layout_data && layoutData.layout_data.parking_slots) || [];
        } else {
          try {
            const psr = await apiFetch(`/api/parking-slots?layout=${layoutId}`);
            parkingSlots = psr?.data || psr || [];
          } catch (e) { /* ignore */ }
          if ((parkingSlots || []).length === 0) {
            try { slotsJson = await apiFetch(`/api/parking-assignments/by-layout/${layoutId}`); } catch (e) { /* ignore */ }
            const slotsFromAsg = (slotsJson?.data || slotsJson || []);
            if (Array.isArray(slotsFromAsg)) parkingSlots = slotsFromAsg.map((a: any) => a.parking_slot).filter(Boolean);
          }
        }
      } catch (e) {
        // fallback to direct endpoints
        try { const psr = await apiFetch(`/api/parking-slots?layout=${layoutId}`); parkingSlots = psr?.data || psr || []; } catch (e) { /* ignore */ }
      }

      // normalize slots to same shape used on ParkingAssignment page
      const normalize = (s: any) => ({
        id: s.id,
        position_x: s.position_x ?? s.x_coordinate ?? s.x ?? 0,
        position_y: s.position_y ?? s.y_coordinate ?? s.y ?? 0,
        width: s.width ?? 60,
        height: s.height ?? 120,
        rotation: s.rotation ?? (s.metadata && s.metadata.rotation) ?? 0,
        space_number: s.space_number ?? (s.metadata && s.metadata.name) ?? `#${s.id}`,
        space_type: s.space_type ?? (s.metadata && s.metadata.type) ?? 'standard',
        space_status: s.space_status ?? (s.metadata && s.metadata.status) ?? 'available',
        metadata: s.metadata ?? {}
      });
      const normalizedSlots = (parkingSlots || []).map(normalize);
      // Derive vehicle type robustly (same logic as refreshSlots)
  const rawVehicleType = (selectedVehicle && selectedVehicle.vehicle_type) ? selectedVehicle.vehicle_type : (user?.vehicles?.length ? (user.vehicles[0]?.vehicle_type || user.userDetail?.vehicle_type) : (user?.userDetail?.vehicle_type ?? (user?.userDetail?.plate_number ? 'car' : undefined)));
  let vehicleTypeNorm = String(rawVehicleType ?? 'car').toLowerCase();
  if (/suv|sedan|van|truck|auto|vehicle/.test(vehicleTypeNorm)) vehicleTypeNorm = 'car';
  if (/motor|moto|bike|biker/.test(vehicleTypeNorm)) vehicleTypeNorm = 'motorcycle';
  if (/bicycle|cycle|pushbike/.test(vehicleTypeNorm)) vehicleTypeNorm = 'bicycle';
      const candidates = normalizedSlots.filter(s => {
        if (!s) return false;
        const status = String(s.space_status ?? (s.metadata && s.metadata.status) ?? '').toLowerCase();
        if (status !== 'available') return false;
        const slotType = String(s.space_type ?? (s.metadata && s.metadata.type) ?? '').toLowerCase();
        if (slotType === 'compact') return ['motorcycle', 'bicycle'].includes(vehicleTypeNorm);
        if (slotType === 'standard') return vehicleTypeNorm === 'car';
        return true;
      });
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] selectLayout vehicleType', { vehicleTypeNorm, rawVehicleType, selected_layout: layoutId, normalizedSlotsLength: normalizedSlots.length, candidates: (candidates||[]).length, sample: normalizedSlots[0] });
      setDebugLog((s) => [...s.slice(-20), `vehicleType=${vehicleTypeNorm} raw=${String(rawVehicleType)} selected_layout=${layoutId} candidates=${(candidates||[]).length}`]);
      // fallback: if no candidates due to type mismatch, fall back to any available slots
      if ((candidates || []).length === 0) {
        const availableFallback = normalizedSlots.filter(s => String(s.space_status ?? (s.metadata && s.metadata.status) ?? '').toLowerCase() === 'available');
        if (availableFallback.length > 0) {
          // eslint-disable-next-line no-console
          console.warn('[GuardScan] selectLayout fallback to any available slots', { availableFallbackLength: availableFallback.length });
          setDebugLog((s) => [...s.slice(-20), `fallback_any_available=${availableFallback.length}`]);
          setSlots(availableFallback);
          if (availableFallback.length > 0) setSelectedSlot(availableFallback[0]);
          if (availableFallback.length === 1) {
            const slotToAssign = availableFallback[0];
            setTimeout(() => { if (!processingRef.current) assignToSlot(slotToAssign); }, 1200);
          }
          return;
        }
      }
      setSlots(candidates || []);
      if (candidates && candidates.length > 0) setSelectedSlot(candidates[0]);
      if (candidates && candidates.length > 0) {
        // If there are candidates, attempt to auto-assign one of them sequentially.
        // We'll try each candidate until one succeeds or all fail.
        const autoAssignCandidates = async (candList: any[]) => {
          setAutoAssignInProgress(true);
          autoAssignAbortRef.current = false;
          try {
            for (let i = 0; i < candList.length; i++) {
              if (autoAssignAbortRef.current) {
                setAutoAssignStatus('Cancelled');
                return false;
              }
              const s = candList[i];
              const attemptLabel = `attempt ${i+1}/${candList.length} slot=${s.id}`;
              setAutoAssignStatus(`Trying ${s.space_number || s.id} (${i+1}/${candList.length})`);
              console.warn('[GuardScan] attempting automated assign to candidate', { index: i, slotId: s.id });
              setDebugLog((d) => [...d.slice(-40), `autoAttempt slot=${s.id} idx=${i}`]);
              // be polite and wait a short moment so UI updates
              await new Promise(r => setTimeout(r, 600));
              try {
                const res = await attemptAssign(s);
                if (res && res.success) {
                  console.warn('[GuardScan] automated assign succeeded', { slotId: s.id });
                  setDebugLog((d) => [...d.slice(-40), `autoAssign success slot=${s.id}`]);
                  setAutoAssignStatus(`Assigned ${s.space_number || s.id}`);
                  // show visible confirmation
                  Alert.alert('Auto-assign', `Assigned slot ${s.space_number || s.id}`);
                  // refresh UI state similar to manual assign
                  setUser(null); setSlots([]); setSelectedSlot(null); setScanned(false);
                  return true;
                }
                // otherwise log and continue
                console.warn('[GuardScan] automated assign failed for slot', { slotId: s.id, err: res && res.error });
                setDebugLog((d) => [...d.slice(-40), `autoAssign failed slot=${s.id} err=${String(res?.error?.message || res?.error)}`]);
                setAutoAssignStatus(`Failed ${s.space_number || s.id}`);
              } catch (e:any) {
                console.warn('[GuardScan] automated assign exception', e);
                setAutoAssignStatus(`Error ${s.space_number || s.id}`);
              }
            }
            setAutoAssignStatus('No candidate succeeded');
            Alert.alert('Auto-assign', 'No candidate succeeded');
            return false;
          } finally {
            setAutoAssignInProgress(false);
          }
        };
        // run auto-assign in background after a short delay so the UI is stable
        setTimeout(() => {
          if (!processingRef.current) autoAssignCandidates(candidates).then((ok) => {
            if (!ok) console.warn('[GuardScan] automated assign: no candidate succeeded');
          });
        }, 1200);
      }
    } catch (e:any) {
      console.warn('[GuardScan] selectLayout failed', e);
      Alert.alert('Error', 'Failed to load slots for layout');
    } finally { setLoading(false); }
  };

  // Fallback removed — use native scanner only

  const assignSelected = async () => {
    if (!selectedSlot || !user) return Alert.alert('Missing', 'No slot or user selected');
    setConfirmVisible(true);
  };

  const doAssign = async () => {
    setConfirmVisible(false);
    setLoading(true);
    try {
  // derive a normalized assignee_type expected by server: use numeric role id on user record
  // role id 4 => Faculty => 'faculty', otherwise 'guest'
  // derive assignee_type from role name when available; fall back to mapping by role id
  const roleNameFromObj = (user && user.role && typeof user.role === 'object' && (user.role.name || user.role.display_name)) ? (user.role.name || user.role.display_name) : null;
  const roleNameRaw = roleNameFromObj || (user?.role && typeof user.role === 'string' ? user.role : null) || null;
  const roleId = (user && user.role && typeof user.role === 'object' && user.role.id) ? Number(user.role.id) : (user?.role_id ? Number(user.role_id) : (user?.userDetail?.role_id ? Number(user.userDetail.role_id) : null));
  const roleMap: Record<number, string> = { 3: 'student', 4: 'faculty', 5: 'employee', 6: 'admin', 7: 'guard' };
  const roleNameResolved = roleNameRaw ? String(roleNameRaw) : (roleId ? (roleMap[roleId] || null) : null);
  const assignee_type = roleNameResolved ? roleNameResolved.toLowerCase() : null;
      const rawVehicleTypeForAssign = (selectedVehicle && selectedVehicle.vehicle_type) ? selectedVehicle.vehicle_type : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].vehicle_type : user.userDetail?.vehicle_type;
      let vehicle_type_for_assign = String(rawVehicleTypeForAssign ?? 'car').toLowerCase();
      // canonicalize common variants to server-expected values
      if (/suv|sedan|van|truck|auto|vehicle/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'car';
      if (/motor|moto|bike|biker/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'motorcycle';
      if (/bicycle|cycle|pushbike/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'bicycle';
      let vehicle_color_for_assign = (selectedVehicle && (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour)) ? (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour) : (user.userDetail && (user.userDetail.vehicle_color || user.userDetail.color)) ? (user.userDetail.vehicle_color || user.userDetail.color) : 'unknown';
      // If vehicle_color still missing, try to fetch from vehicles endpoint for the user
      if ((!vehicle_color_for_assign || vehicle_color_for_assign === 'unknown' || vehicle_color_for_assign === '') && user?.id) {
        try {
          const vs = await apiFetch(`/api/vehicles?user=${user.id}`);
          const vehiclesFromApi = vs?.data || vs || [];
          if (Array.isArray(vehiclesFromApi) && vehiclesFromApi.length > 0) {
            const plate = (selectedVehicle && (selectedVehicle.plate_number || selectedVehicle.plate)) || (user.vehicles && user.vehicles[0] && (user.vehicles[0].plate_number || user.vehicles[0].plate)) || user.userDetail?.plate_number;
            let found = null;
            if (plate) {
              found = vehiclesFromApi.find((x:any) => String((x.plate_number || x.plate || '')).trim().toLowerCase() === String(plate).trim().toLowerCase());
            }
            if (!found) found = vehiclesFromApi[0];
            if (found) vehicle_color_for_assign = found.vehicle_color || found.color || found.colour || vehicle_color_for_assign || 'unknown';
          }
        } catch (e) {
          console.warn('[GuardScan] failed to fetch vehicles for color enrichment', e);
        }
      }
  const faculty_position = user.userDetail?.position || user.userDetail?.faculty_position || null;
  // format start_time as SQL datetime 'YYYY-MM-DD HH:MM:SS'
  const _now = new Date();
  const pad = (n:number) => String(n).padStart(2, '0');
  const nowSql = `${_now.getFullYear()}-${pad(_now.getMonth()+1)}-${pad(_now.getDate())} ${pad(_now.getHours())}:${pad(_now.getMinutes())}:${pad(_now.getSeconds())}`;
      const body: any = {
  parking_slot_id: selectedSlot?.id,
  user_id: user.id,
        vehicle_plate: (selectedVehicle && selectedVehicle.plate_number) ? selectedVehicle.plate_number : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].plate_number : user.userDetail?.plate_number,
        vehicle_type: vehicle_type_for_assign,
  vehicle_color: vehicle_color_for_assign,
  start_time: nowSql,
        end_time: null,
        faculty_position: faculty_position,
        assignment_type: 'assign',
        purpose: 'parking',
        assignee_type: assignee_type
      };
      // Attach name fields: if role is faculty send faculty_name, otherwise when user_id is absent send guest_name
      if (assignee_type === 'faculty') {
        body.faculty_name = user.userDetail?.name || user.name || null;
        body.guest_name = null;
      } else {
        body.guest_name = user.id ? null : (user.userDetail?.name || user.name || null);
      }
      try {
        await apiFetch('/api/parking-assignments', { method: 'POST', body: JSON.stringify(body) });
        Alert.alert('Assigned', 'Parking slot assigned successfully');
        setUser(null); setSlots([]); setSelectedSlot(null); setScanned(false);
      } catch (err: any) {
        // mirror error handling used in assignToSlot
        if (err && err.status === 403) {
          Alert.alert('Assign failed', 'Forbidden: ensure you are logged in as a guard');
          setErrorDetail('Forbidden');
          return;
        }
        if (err && err.status === 422) {
          const msg = (err.body && err.body.errors) ? JSON.stringify(err.body.errors) : JSON.stringify(err.body || err);
          setErrorDetail(msg);
          Alert.alert('Assign failed', msg);
          return;
        }
        const msg = err && err.body ? JSON.stringify(err.body) : String(err?.message || err);
        setErrorDetail(msg);
        Alert.alert('Assign failed', msg);
        return;
      }
    } catch (e: any) {
      setErrorDetail(e?.message || 'Unexpected');
      Alert.alert('Error', String(e?.message || 'Unexpected'));
    } finally { setLoading(false); }
  };

  // Assign the given parking slot to the currently scanned user immediately.
  const assignToSlot = async (slot: any) => {
    if (!slot || !user) return Alert.alert('Missing', 'No slot or user selected');
    // prevent re-entrancy
    if (processingRef.current) {
      console.warn('[GuardScan] assign ignored, processing ongoing');
      return;
    }
    processingRef.current = true;
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      // derive role mapping same as doAssign
      const roleNameFromObj = (user && user.role && typeof user.role === 'object' && (user.role.name || user.role.display_name)) ? (user.role.name || user.role.display_name) : null;
      const roleNameRaw = roleNameFromObj || (user?.role && typeof user.role === 'string' ? user.role : null) || null;
      const roleIdLocal = (user && user.role && typeof user.role === 'object' && user.role.id) ? Number(user.role.id) : (user?.role_id ? Number(user.role_id) : (user?.userDetail?.role_id ? Number(user.userDetail.role_id) : null));
      const roleMapLocal: Record<number, string> = { 3: 'student', 4: 'faculty', 5: 'employee', 6: 'admin', 7: 'guard' };
      const roleNameResolvedLocal = roleNameRaw ? String(roleNameRaw) : (roleIdLocal ? (roleMapLocal[roleIdLocal] || 'guest') : 'guest');
      const assignee_type_local = roleNameResolvedLocal ? roleNameResolvedLocal.toLowerCase() : 'guest';
      const rawVehicleTypeForAssign = (selectedVehicle && selectedVehicle.vehicle_type) ? selectedVehicle.vehicle_type : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].vehicle_type : user.userDetail?.vehicle_type;
      let vehicle_type_for_assign = String(rawVehicleTypeForAssign ?? 'car').toLowerCase();
      if (/suv|sedan|van|truck|auto|vehicle/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'car';
      if (/motor|moto|bike|biker/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'motorcycle';
      if (/bicycle|cycle|pushbike/.test(vehicle_type_for_assign)) vehicle_type_for_assign = 'bicycle';
      let vehicle_color_for_assign = (selectedVehicle && (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour)) ? (selectedVehicle.vehicle_color || selectedVehicle.color || selectedVehicle.colour) : (user.userDetail && (user.userDetail.vehicle_color || user.userDetail.color)) ? (user.userDetail.vehicle_color || user.userDetail.color) : 'unknown';
      if ((!vehicle_color_for_assign || vehicle_color_for_assign === 'unknown' || vehicle_color_for_assign === '') && user?.id) {
        try {
          const vs = await apiFetch(`/api/vehicles?user=${user.id}`);
          const vehiclesFromApi = vs?.data || vs || [];
          if (Array.isArray(vehiclesFromApi) && vehiclesFromApi.length > 0) {
            const plate = (selectedVehicle && (selectedVehicle.plate_number || selectedVehicle.plate)) || (user.vehicles && user.vehicles[0] && (user.vehicles[0].plate_number || user.vehicles[0].plate)) || user.userDetail?.plate_number;
            let found = null;
            if (plate) {
              found = vehiclesFromApi.find((x:any) => String((x.plate_number || x.plate || '')).trim().toLowerCase() === String(plate).trim().toLowerCase());
            }
            if (!found) found = vehiclesFromApi[0];
            if (found) vehicle_color_for_assign = found.vehicle_color || found.color || found.colour || vehicle_color_for_assign || 'unknown';
          }
        } catch (e) {
          console.warn('[GuardScan] failed to fetch vehicles for color enrichment', e);
        }
      }
      let faculty_position_local = user.userDetail?.position || user.userDetail?.faculty_position || null;
      const _now = new Date();
      const pad = (n:number) => String(n).padStart(2, '0');
      const nowSql = `${_now.getFullYear()}-${pad(_now.getMonth()+1)}-${pad(_now.getDate())} ${pad(_now.getHours())}:${pad(_now.getMinutes())}:${pad(_now.getSeconds())}`;
      const body: any = {
        parking_slot_id: slot.id,
        user_id: user.id,
        vehicle_plate: (selectedVehicle && selectedVehicle.plate_number) ? selectedVehicle.plate_number : (user.vehicles && user.vehicles[0]) ? user.vehicles[0].plate_number : user.userDetail?.plate_number,
        vehicle_type: vehicle_type_for_assign,
        vehicle_color: vehicle_color_for_assign,
        start_time: nowSql,
        end_time: null,
        faculty_position: faculty_position_local,
        assignment_type: 'assign',
        purpose: 'parking',
        assignee_type: assignee_type_local
      };
      if (assignee_type_local === 'faculty' || assignee_type_local === 'employee') {
        body.faculty_name = user.userDetail?.name || user.name || null;
        faculty_position_local = faculty_position_local || user.userDetail?.position || null;
        body.faculty_position = faculty_position_local;
        body.guest_name = null;
      } else {
        body.guest_name = user.userDetail?.name || user.name || null;
        body.faculty_name = null;
      }
      // eslint-disable-next-line no-console
      console.warn('[GuardScan] assignToSlot request', body);
      try {
        if (scannedToken) body.scan_token = scannedToken;
        const json = await apiFetch('/api/parking-assignments', { method: 'POST', body: JSON.stringify(body) });
        // eslint-disable-next-line no-console
        console.warn('[GuardScan] assignToSlot success', json);
      } catch (err: any) {
        console.warn('[GuardScan] assignToSlot error', err);
        if (err && err.status === 403) {
          Alert.alert('Assign failed', 'Forbidden: ensure you are logged in as a guard');
          setErrorDetail('Forbidden');
          return;
        }
        if (err && err.status === 422) {
          const errorsObj = err.body && err.body.errors ? err.body.errors : null;
          let msg = 'Validation failed';
          if (errorsObj && typeof errorsObj === 'object') {
            const parts: string[] = [];
            for (const k of Object.keys(errorsObj)) {
              const v = errorsObj[k];
              if (Array.isArray(v)) parts.push(`${k}: ${v.join(', ')}`);
              else parts.push(`${k}: ${String(v)}`);
            }
            msg = parts.join('\n');
          } else if (err.body && err.body.message) {
            msg = err.body.message;
          }
          setErrorDetail(msg);
          Alert.alert('Validation failed', msg);
          return;
        }
        const serverMsg = err && err.body ? (err.body.error || err.body.message || JSON.stringify(err.body)) : String(err?.message || err);
        setErrorDetail(serverMsg);
        Alert.alert('Assign failed', serverMsg);
        return;
      }
      Alert.alert('Assigned', 'Parking slot assigned successfully');
      setUser(null); setSlots([]); setSelectedSlot(null); setScanned(false);
    } catch (e: any) {
      setErrorDetail(e?.message || 'Unexpected');
      Alert.alert('Error', String(e?.message || 'Unexpected'));
    } finally { setLoading(false); }
  };

  // reset scanner helper
  const resetScanner = () => {
    try { setScanned(false); } catch (e) { /* ignore */ }
    try { setShowCamera(true); } catch (e) { /* ignore */ }
    try { setScannedToken(null); } catch (e) { /* ignore */ }
    processingRef.current = false;
  };

  // If permissions are unknown, prompt the user to request camera access.
  if (hasPermission === null) {
    return (
      <View style={styles.center}>
        <Text style={{ textAlign: 'center', marginBottom: 12, marginTop: 350 }}>Camera permission is required to use the scanner.</Text>
        <TouchableOpacity
  onPress={async () => {
    // show a brief requesting state
    setHasPermission(null);
    await requestPermissions();
  }}
  style={styles.requestPermissionButton}
>
  <Text style={styles.requestPermissionButtonText}>Request Camera Permission</Text>
</TouchableOpacity>
      </View>
    );
  }

  // If permissions denied, show fallback UI with clear actions
  if (hasPermission === false) {
    return (
      <View style={styles.center}>
        <Text style={{textAlign:'center', marginBottom:12}}>Barcode scanner native module not available or camera permission denied.</Text>
        <Text style={{textAlign:'center', marginBottom:12}}>Please run a native build or an Expo dev client so the native camera module is present.</Text>
        <View style={{ marginTop: 12 }}>
          <Button title="Retry Permission" onPress={async () => { await requestPermissions(); }} />
        </View>
        <View style={{ marginTop: 12 }}>
          <Button title="Open App Settings" onPress={() => { Linking.openSettings(); }} />
        </View>
      </View>
    );
  }

  // No manual entry UI; rely on native scanner

  return (
    <View style={styles.container}>
      <Header title="Guard Scanner" subtitle={`Scan QR to ${scanMode === 'assign' ? 'assign' : 'exit'} parking`} />

      {/* Scan mode segmented control */}
      <View style={styles.segmentRow}>
        <TouchableOpacity
          onPress={() => setScanMode('assign')}
          style={[styles.segmentButton, scanMode === 'assign' ? styles.segmentActive : null]}>
          <Text style={[styles.segmentText, scanMode === 'assign' ? styles.segmentTextActive : null]}>Assign</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setScanMode('exit')}
          style={[styles.segmentButton, scanMode === 'exit' ? styles.segmentActive : null]}>
          <Text style={[styles.segmentText, scanMode === 'exit' ? styles.segmentTextActive : null]}>Exit</Text>
        </TouchableOpacity>
      </View>

      {/* Camera / Scanner area */}
      {!scanned && (
        <View style={styles.scanner}>
          <View style={styles.cameraContainer}>
            {(() => {
              try {
                // eslint-disable-next-line no-console
                console.warn('[GuardScan] attempting to resolve Camera component, hasPermission=', hasPermission, 'cameraLoading=', cameraLoading, 'moduleLoaded=', !!CameraModule);
                const Imported: any = CameraModule as any;
                if (cameraLoading) {
                  return (
                    <View style={styles.cameraPlaceholder}>
                      <ActivityIndicator size="large" color="#C34C4D" />
                      <Text style={styles.cameraPlaceholderText}>Loading camera module…</Text>
                    </View>
                  );
                }
                if (!Imported) {
                  return (
                    <View style={styles.cameraPlaceholder}>
                      <Text style={styles.cameraPlaceholderText}>Camera not available. Rebuild or run dev client.</Text>
                    </View>
                  );
                }
                const tryKeys = ['Camera', 'camera', 'default', 'Default', 'ExpoCamera'];
                let Candidate: any = null;
                if (typeof Imported === 'function') Candidate = Imported;
                if (!Candidate && Imported && typeof Imported === 'object') {
                  for (const k of tryKeys) {
                    if (typeof Imported[k] === 'function') { Candidate = Imported[k]; break; }
                  }
                  if (!Candidate) {
                    for (const v of Object.values(Imported)) {
                      if (typeof v === 'function') { Candidate = v; break; }
                    }
                  }
                }
                if (!Candidate) {
                  const available = Imported && typeof Imported === 'object' ? Object.keys(Imported).join(', ') : String(typeof Imported);
                  // eslint-disable-next-line no-console
                  console.warn('[GuardScan] Camera exports available:', available);
                  return (
                    <View style={styles.cameraPlaceholder}>
                      <Text style={styles.cameraPlaceholderText}>Camera component not available.</Text>
                      <Text style={styles.cameraExportInfo}>Detected exports: {available}</Text>
                    </View>
                  );
                }
                const CameraComp: any = Candidate;
                const cameraProps: any = {
                  style: { flex: 1 },
                  type: 'back',
                  onBarcodeScanned: scanned ? undefined : handleBarCodeScanned,
                  onBarCodeScanned: scanned ? undefined : handleBarCodeScanned,
                  barcodeScannerSettings: {}
                };
                return <CameraComp {...cameraProps} />;
              } catch (e) {
                return <Text style={styles.cameraPlaceholderText}>Camera component not available. Ensure `expo-camera` is installed.</Text>;
              }
            })()}

            {/* scanning guide overlay */}
            <View pointerEvents="none" style={styles.scanOverlay}>
              <View style={styles.overlayRow} />
              <View style={styles.overlayCenter}>
                <View style={styles.overlaySide} />
                <View style={styles.scanFrame} />
                <View style={styles.overlaySide} />
              </View>
              <View style={styles.overlayRow}>
                <Text style={styles.scanHint}>Align QR inside frame</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Processing overlay */}
      {loading && (
        <View style={styles.processingOverlay} pointerEvents="none">
          <View style={styles.processingBox}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={{ color: '#fff', marginTop: 8 }}>Processing…</Text>
          </View>
        </View>
      )}

      {/* User card */}
      {user && (
        <Card style={styles.userCard}>
          <View style={styles.userHeader}>
            <Text style={styles.userName}>{user.name}</Text>
            {user.userDetail?.from_pending ? <View style={styles.badge}><Text style={styles.badgeText}>Pending</Text></View> : null}
          </View>

          <View style={styles.userRow}>
            <Text style={styles.userLabel}>Plate</Text>
            <Text style={styles.userValue}>{selectedVehicle?.plate_number || (user.vehicles && user.vehicles[0]?.plate_number) || '—'}</Text>
          </View>
          <View style={styles.userRow}>
            <Text style={styles.userLabel}>Department</Text>
            <Text style={styles.userValue}>{user.userDetail?.department ?? user.department ?? 'N/A'}</Text>
          </View>
          <View style={styles.userRow}>
            <Text style={styles.userLabel}>ID No</Text>
            <Text style={styles.userValue}>{user.userDetail?.student_no || user.userDetail?.faculty_id || user.userDetail?.employee_id || 'N/A'}</Text>
          </View>

          {user.userDetail?.id_path ? (
            <View style={styles.idPreview}>
              {(() => {
                const uri = String(user.userDetail.id_path);
                const isImage = /\.(jpe?g|png|gif|webp)(\?|#|$)/i.test(uri) || /^data:image\//i.test(uri);
                if (isImage) {
                  return (
                    <TouchableOpacity onPress={() => { try { Linking.openURL(uri); } catch (e) { /* ignore */ } }}>
                      <Image source={{ uri }} style={styles.idImage} resizeMode="cover" />
                    </TouchableOpacity>
                  );
                }
                return (
                  <TouchableOpacity onPress={() => { try { Linking.openURL(uri); } catch (e) { /* ignore */ } }} style={styles.idDocButton}>
                    <Text style={styles.idDocText}>View ID document</Text>
                  </TouchableOpacity>
                );
              })()}
            </View>
          ) : null}

          {autoAssignStatus ? <Text style={styles.autoAssignText}>Auto-assign: {autoAssignStatus}</Text> : null}
          {autoAssignInProgress ? <PrimaryButton title="Cancel auto-assign" onPress={() => { autoAssignAbortRef.current = true; setAutoAssignStatus('Cancelling'); }} style={{ marginTop: 8 }} /> : null}
        </Card>
      )}

      {/* Vehicle picker */}
      {user && scanned && showVehiclePicker && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Choose vehicle</Text>
          <View style={styles.vehicleRow}>
            {(user.vehicles || []).map((v:any) => {
              const t = String(v.vehicle_type || '').toLowerCase();
              const emoji = t.includes('motor') ? '🏍️' : t.includes('bicycle') ? '🚲' : '🚗';
              const isSelected = selectedVehicle && selectedVehicle.id === v.id;
              return (
                <TouchableOpacity
                  key={v.id}
                  onPress={() => { setSelectedVehicle(v); setShowVehiclePicker(false); loadLayouts(); }}
                  style={[styles.vehicleCard, isSelected ? styles.vehicleCardSelected : null]}>
                  <Text style={styles.vehicleEmoji}>{emoji}</Text>
                  <Text style={styles.vehiclePlate}>{v.plate_number || v.plate || 'No plate'}</Text>
                  <Text style={styles.vehicleType}>{v.vehicle_type || 'unknown'}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Layout picker */}
      {user && scanned && !showVehiclePicker && layouts && layouts.length > 0 && !selectedLayoutId && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Choose layout</Text>
          {layouts.map(l => (
            <TouchableOpacity key={l.id} onPress={() => selectLayout(l.id)} style={styles.layoutCard}>
              <Text style={{ flex: 1 }}>{l.name} <Text style={styles.muted}>({(l.parking_slots || []).length} slots)</Text></Text>
              <Text style={styles.layoutIcon}>🗺️</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Slots list */}
      {slots.length > 0 && (
        <View style={styles.list}>
          <View style={styles.listHeader}>
            <Text style={styles.title}>Available slots ({slots.length})</Text>
            <View style={styles.listActions}>
              <TouchableOpacity style={styles.linkButton} onPress={() => { if (lastLayoutId) router.push({ pathname: '/parking-assignment/[id]', params: { id: String(lastLayoutId) } } as any); else Alert.alert('No layout', 'No layout selected'); }}>
                <Text style={styles.linkText}>View layout</Text>
              </TouchableOpacity>
              {autoAssignInProgress ? (
                <TouchableOpacity style={[styles.linkButton, { marginLeft: 8 }]} onPress={() => { autoAssignAbortRef.current = true; setAutoAssignStatus('Cancelling'); }}>
                  <Text style={styles.linkText}>Cancel</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <FlatList
            data={slots}
            keyExtractor={(i:any)=>String(i.id)}
            renderItem={({item})=> (
              <TouchableOpacity onPress={()=>{ setSelectedSlot(item); assignToSlot(item); }} style={[styles.slotCard, selectedSlot?.id===item.id?styles.slotSelected:null]}>
                <View style={styles.slotLeft}>
                  <Text style={styles.slotNumber}>#{item.space_number}</Text>
                  <Text style={styles.slotMeta}>{item.space_type} • {item.space_status}</Text>
                </View>
                <View style={styles.slotRight}>
                  <Text style={styles.slotAction}>Assign</Text>
                </View>
              </TouchableOpacity>
            )}
          />

          {slots.length === 1 && !loading && (
            <PrimaryButton title="Auto-assign this slot" onPress={() => assignToSlot(slots[0])} />
          )}

          <PrimaryButton title="Assign Selected Slot" onPress={assignSelected} style={{ marginTop: 10 }} />
        </View>
      )}

      {scanned && !loading && (
        <TouchableOpacity style={styles.scanAgainButton} onPress={()=>{ setScanned(false); setUser(null); setSlots([]); setSelectedSlot(null); }}>
          <Text style={styles.scanAgainText}>Scan Again</Text>
        </TouchableOpacity>
      )}

      {/* Debug panel removed for production UI */}
    </View>
  );
}



const styles = StyleSheet.create({
  container: { flex: 1, padding: 12, backgroundColor: '#F6F7FA' },
  segmentRow: { flexDirection: 'row', justifyContent: 'center', paddingVertical: 8, gap: 8 },
  segmentButton: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: 8, backgroundColor: '#EFEFEF', marginHorizontal: 6 },
  segmentActive: { backgroundColor: '#C34C4D', elevation: 2 },
  segmentText: { color: '#333', fontWeight: '600' },
  segmentTextActive: { color: '#fff' },

  scanner: { height: 280, borderRadius: 12, overflow: 'hidden', marginVertical: 8, backgroundColor: '#000' },
  cameraContainer: { flex: 1 },
  cameraPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cameraPlaceholderText: { color: '#fff', marginTop: 8, textAlign: 'center', paddingHorizontal: 12 },
  cameraExportInfo: { marginTop: 6, fontSize: 12, color: '#ddd', textAlign: 'center' },

  scanOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  overlayRow: { height: 70, width: '100%', alignItems: 'center', justifyContent: 'center' },
  overlayCenter: { flexDirection: 'row', alignItems: 'center' },
  overlaySide: { width: 30, height: 160, backgroundColor: 'rgba(0,0,0,0.45)' },
  scanFrame: { width: 220, height: 160, borderRadius: 8, borderWidth: 2, borderColor: '#fff', borderStyle: 'dashed' },
  scanHint: { color: '#fff', fontSize: 12, marginTop: 8 },

  processingOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  processingBox: { padding: 16, backgroundColor: '#222', borderRadius: 8, alignItems: 'center' },

  userCard: { margin: 12, padding: 12, backgroundColor: '#fff', borderRadius: 10 },
  userHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  userName: { fontSize: 16, fontWeight: '700' },
  badge: { backgroundColor: '#F59E0B', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 16 },
  badgeText: { color: '#fff', fontWeight: '700', fontSize: 12 },

  userRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  userLabel: { color: '#6B7280', fontSize: 13 },
  userValue: { fontWeight: '600' },

  idPreview: { marginTop: 10 },
  idImage: { width: 120, height: 80, borderRadius: 6 },
  idDocButton: { padding: 8, backgroundColor: '#EFEFEF', borderRadius: 6 },
  idDocText: { color: '#333' },

  autoAssignText: { marginTop: 8, color: '#6B7280' },

  section: { marginHorizontal: 12, marginTop: 8 },
  sectionTitle: { fontWeight: '700', marginBottom: 8 },

  vehicleRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  vehicleCard: { width: '48%', backgroundColor: '#fff', padding: 12, borderRadius: 8, marginBottom: 8, alignItems: 'center', borderWidth: 1, borderColor: '#EEE' },
  vehicleCardSelected: { borderColor: '#C34C4D', shadowColor: '#C34C4D', shadowOpacity: 0.15, elevation: 3 },
  vehicleEmoji: { fontSize: 28 },
  vehiclePlate: { marginTop: 8, fontWeight: '700' },
  vehicleType: { marginTop: 4, color: '#6B7280', fontSize: 12 },

  layoutCard: { padding: 12, backgroundColor: '#fff', marginBottom: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#EEE' },
  layoutIcon: { fontSize: 20, marginLeft: 8 },
  muted: { color: '#6B7280' },

  list: { flex: 1, marginHorizontal: 12, marginTop: 8 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listActions: { flexDirection: 'row', alignItems: 'center' },
  linkButton: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6, backgroundColor: '#fff', borderWidth: 1, borderColor: '#EEE' },
  linkText: { color: '#1F2937', fontWeight: '600' },

  title: { fontWeight: '700', marginBottom: 6 },
  slotCard: { padding: 12, backgroundColor: '#fff', marginBottom: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#EEE' },
  slotSelected: { backgroundColor: '#E6F0FF', borderColor: '#9FC9FF' },
  slotLeft: { flex: 1 },
  slotNumber: { fontWeight: '700' },
  slotMeta: { color: '#6B7280', marginTop: 4 },
  slotRight: { alignItems: 'center', justifyContent: 'center' },
  slotAction: { color: '#C34C4D', fontWeight: '700' },

  scanAgainButton: { margin: 12, padding: 12, alignItems: 'center', borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#EEE' },
  scanAgainText: { color: '#1F2937', fontWeight: '700' },

  debugPanel: { position: 'absolute', left: 8, right: 8, bottom: 8, maxHeight: 160, backgroundColor: 'rgba(255,255,255,0.92)', padding: 8, borderRadius: 6 },
  
  requestPermissionButton: {
  backgroundColor: '#c04a4a',
  paddingVertical: 12,
  paddingHorizontal: 20,
  borderRadius: 6,
  alignItems: 'center',
  marginVertical: 4
},
requestPermissionButtonText: {
  color: '#fff',
  fontWeight: '600'
}
});