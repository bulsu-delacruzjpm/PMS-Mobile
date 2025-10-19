import React, { useEffect, useRef, useState } from 'react';
import * as ScreenOrientation from 'expo-screen-orientation';
import { View, Text, ActivityIndicator, ScrollView, ImageBackground, StyleSheet, Animated, Pressable, useWindowDimensions, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { PanGestureHandler, PinchGestureHandler, State, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useLocalSearchParams } from 'expo-router';
import { apiFetch } from '../_lib/api';
import { useRouter } from 'expo-router';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// window dimensions are read inside the component so they update on rotation

function computeCanvasSize(slots: any[]) {
  // compute bounding box from slots positions
  let maxX = 400;
  let maxY = 300;
  slots.forEach(s => {
    const x = s.position_x ?? s.x_coordinate ?? s.x ?? 0;
    const y = s.position_y ?? s.y_coordinate ?? s.y ?? 0;
    const w = s.width ?? 60;
    const h = s.height ?? 120;
    maxX = Math.max(maxX, x + w + 20);
    maxY = Math.max(maxY, y + h + 20);
  });
  return { w: Math.ceil(maxX), h: Math.ceil(maxY) };
}

const ParkingAssignmentPage = () => {
  const params = useLocalSearchParams();
  const id = (params as any)?.id;
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [loading, setLoading] = useState(true);
  const [layout, setLayout] = useState<any>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [canvasSize, setCanvasSize] = useState({ w: 1024, h: 768 });
  const [selectedSlot, setSelectedSlot] = useState<any>(null);
  const [highlightSlotId, setHighlightSlotId] = useState<string | null>(null);
  const [legendVisible, setLegendVisible] = useState<boolean>(true);
  const [assignedOnly, setAssignedOnly] = useState<boolean>(false);
  const [sidebarVisible, setSidebarVisible] = useState<boolean>(true);
  const router = useRouter();

  // Manual starting position and zoom (adjust these values to change initial view)
  const MANUAL_START_X = -200; // Adjust this to move initial view left/right
  const MANUAL_START_Y = -300; // Adjust this to move initial view up/down
  const MANUAL_ZOOM = 0.7; // Adjust this to change initial zoom level (1.0 = auto-fit, 0.5 = zoomed out, 2.0 = zoomed in)
  
  // Animated pan & zoom
  const scale = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.ValueXY({ x: MANUAL_START_X, y: MANUAL_START_Y })).current;
  const lastScale = useRef(1);
  const lastPan = useRef({ x: 0, y: 0 });
  const originalScaleRef = useRef(1);
  const maxZoomFactor = useRef(3);
  // helper refs for imperative control
  const scaleRef = useRef(scale);
  const panRef = useRef(pan);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const layoutResp = await apiFetch(`/api/parking-layouts/${id}`);
        const data = layoutResp?.data || layoutResp;
        if (!mounted) return;
        setLayout(data);

          const layoutSlots = data?.parking_slots || (data?.layout_data?.parking_slots) || [];
        // normalize slot fields
        const normalized = layoutSlots.map((s: any) => ({
          id: s.id,
          position_x: s.position_x ?? s.x_coordinate ?? s.x ?? 0,
          position_y: s.position_y ?? s.y_coordinate ?? s.y ?? 0,
          width: s.width ?? 60,
          height: s.height ?? 120,
          rotation: s.rotation ?? (s.metadata && s.metadata.rotation) ?? 0,
          space_number: s.space_number ?? (s.metadata && s.metadata.name) ?? `#${s.id}`,
          space_type: s.space_type ?? (s.metadata && s.metadata.type) ?? 'standard',
          // treat 'completed' as available so it doesn't display as a special state
          space_status: (s.space_status === 'completed' ? 'available' : (s.space_status ?? (s.metadata && s.metadata.status) ?? 'available')),
          metadata: s.metadata ?? {}
        }));
        setSlots(normalized);

        // if caller requested a highlight for a specific slot via query param, pick it
        try {
          const q = (params as any)?.highlightSlotId || (params as any)?.highlightslotid || null;
          if (q) {
            setHighlightSlotId(String(q));
          }
        } catch (e) {}

        // fetch assignments
        let asg: any[] = [];
        try {
          const ares = await apiFetch(`/api/parking-assignments/by-layout/${id}`);
          // filter out completed assignments so the layout treats them as available
          const raw = ares || [];
          asg = (raw || []).filter((a: any) => {
            const st = (a?.status || a?.data?.status || '').toString().toLowerCase();
            return st !== 'completed';
          });
        } catch (e) {
          console.warn('Failed to fetch assignments', e);
        }
        setAssignments(asg || []);

  // fixed canvas size (1024x768) — ignore computed size
    // const { w, h } = computeCanvasSize(normalized);
    // setCanvasSize({ w, h });
        // clear any pre-existing selection; highlighting will be handled by the dedicated effect below
        try {
          const q = (params as any)?.highlightSlotId || (params as any)?.highlightslotid || null;
          if (q) setHighlightSlotId(String(q));
        } catch (e) { /* ignore */ }
      } catch (e) {
        console.error('Failed to load parking assignment page', e);
      }
      setLoading(false);
    }
    if (id) load();
    return () => { mounted = false; };
  }, [id]);

  // lock orientation to landscape while this screen is mounted
  useEffect(() => {
    let mounted = true;
    async function lockLandscape() {
      try {
        await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
      } catch (e) {
        // if the API isn't available (web or not installed), ignore
        console.warn('Failed to lock orientation to landscape', e);
      }
    }
    lockLandscape();
    return () => {
      // on unmount, restore to portrait-up
      (async () => {
        try {
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        } catch (e) {
          console.warn('Failed to restore orientation to portrait', e);
        }
      })();
      mounted = false;
    };
  }, []);

  // Pinch & Pan handlers
  const onPinchEvent = Animated.event(
    [{ nativeEvent: { scale: scale } }],
    { useNativeDriver: false }
  );
  const onPinchStateChange = (evt: any) => {
    if (evt.nativeEvent.oldState === State.ACTIVE) {
      // finalize pinch gesture: multiply and clamp to [1, 3]
      let proposed = lastScale.current * evt.nativeEvent.scale;
      if (proposed < 1) proposed = 1; // do not zoom out past original
      if (proposed > 3) proposed = 3; // cap zoom-in
      lastScale.current = proposed;
      scale.setValue(proposed);
    }
  };

  const onPanEvent = Animated.event(
    [{ nativeEvent: { translationX: pan.x, translationY: pan.y } }],
    { useNativeDriver: false }
  );
  const onPanStateChange = (evt: any) => {
    if (evt.nativeEvent.oldState === State.ACTIVE) {
      lastPan.current.x += evt.nativeEvent.translationX;
      lastPan.current.y += evt.nativeEvent.translationY;
      pan.setOffset({ x: lastPan.current.x, y: lastPan.current.y });
      pan.setValue({ x: 0, y: 0 });
    }
  };

  function handleSlotPress(s: any) {
    setSelectedSlot(s);
  }

  function resetView() {
    try {
      lastScale.current = 1;
      scale.setValue(1);
      pan.setOffset({ x: 0, y: 0 });
      pan.setValue({ x: 0, y: 0 });
    } catch (e) { /* ignore */ }
  }

  function zoomToFit() {
    try {
      // reset to original fit-to-screen relative scale (1)
      fitScaleAnim.setValue(fitScale);
      lastScale.current = 1;
      scale.setValue(1);
      const ox = (availableW - canvasSize.w * fitScale) / 2;
      const oy = (availableH - canvasSize.h * fitScale) / 2;
      pan.setOffset({ x: ox, y: oy });
      lastPan.current = { x: ox, y: oy };
      pan.setValue({ x: 0, y: 0 });
    } catch (e) { /* ignore */ }
  }

  function centerOnSelected() {
    try {
      const s = selectedSlot || (highlightSlotId ? slots.find(sl => String(sl.id) === String(highlightSlotId)) : null);
      if (!s) return zoomToFit();
      const fit = (fitScaleAnim && (fitScaleAnim as any)._value) || fitScale;
      const rel = lastScale.current || 1;
      const totalScale = fit * rel;
      const slotCenterX = (s.position_x + (s.width || 60) / 2) * totalScale;
      const slotCenterY = (s.position_y + (s.height || 60) / 2) * totalScale;
      const ox = (availableW / 2) - slotCenterX;
      const oy = (availableH / 2) - slotCenterY;
      pan.setOffset({ x: ox, y: oy });
      lastPan.current = { x: ox, y: oy };
      pan.setValue({ x: 0, y: 0 });
    } catch (e) { /* ignore */ }
  }

  // closeTooltip function removed - using sidebar instead

  // build assignment map
  const assignmentBySlot: Record<string, any> = {};
  assignments.forEach(a => {
    // try many shapes to locate the referenced slot id
    const slotId = a?.parking_slot_id || a?.slot_id || a?.parkingSlot?.id || a?.parking_slot?.id || a?.slot?.id || (a?.data && (a.data.parking_slot_id || a.data.slot_id));
    if (slotId) assignmentBySlot[String(slotId)] = a;
  });

  // compute scale to fit the available window (allow upscaling so small layouts fill the screen)
  const padding = 0;
  const availableW = screenW;
  const availableH = screenH;
  // Apply manual zoom multiplier to the auto-calculated fit scale
  const autoFitScale = Math.min(availableW / (canvasSize.w + padding), availableH / (canvasSize.h + padding)) * 1.03;
  const fitScale = autoFitScale * MANUAL_ZOOM;
  const fitScaleAnim = useRef(new Animated.Value(fitScale)).current;

  // pulsing animation for highlighted slot
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseLoop = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (!highlightSlotId && !selectedSlot) {
      // stop pulse
      if (pulseLoop.current) {
        try { pulseLoop.current.stop(); } catch (e) {}
        pulseAnim.setValue(1);
      }
      return;
    }
    // start pulse
    pulseAnim.setValue(1);
    pulseLoop.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.09, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 700, useNativeDriver: true }),
      ])
    );
    pulseLoop.current.start();
    return () => {
      if (pulseLoop.current) try { pulseLoop.current.stop(); } catch (e) {}
    };
  }, [highlightSlotId, selectedSlot]);

  // Tooltip listeners removed - using sidebar instead

  useEffect(() => {
    // update fitScaleAnim when canvasSize or window size changes
    try { fitScaleAnim.setValue(fitScale); } catch (e) { /* ignore */ }
    // record original fit scale so we can clamp zoom out
    try { originalScaleRef.current = fitScale; } catch (e) {}
    // center the canvas in the available window with manual start position
    try {
      const ox = (availableW - canvasSize.w * fitScale) / 2 + MANUAL_START_X;
      const oy = (availableH - canvasSize.h * fitScale) / 2 + MANUAL_START_Y;
      pan.setOffset({ x: ox, y: oy });
      lastPan.current = { x: ox, y: oy };
      pan.setValue({ x: 0, y: 0 });
    } catch (e) { /* ignore */ }
  }, [canvasSize.w, canvasSize.h, fitScale]);

  // Initial positioning only (no auto-centering on slot selection)
  useEffect(() => {
    try {
      // Set initial manual position with canvas centering
      const ox = (availableW - canvasSize.w * fitScale) / 2 + MANUAL_START_X;
      const oy = (availableH - canvasSize.h * fitScale) / 2 + MANUAL_START_Y;
      pan.setOffset({ x: ox, y: oy });
      pan.setValue({ x: 0, y: 0 });
    } catch (e) { /* ignore */ }
  }, [canvasSize.w, canvasSize.h, availableW, availableH, fitScale]); // Removed selectedSlot and highlightSlotId dependencies

  const bgImage = layout?.background_image && typeof layout.background_image === 'string' ? layout.background_image : null;
  // shared canvas transform used by both the main canvas and the tooltip overlay
  const canvasTransform: any[] = [{ translateX: pan.x }, { translateY: pan.y }, { scale: Animated.multiply(scale, fitScaleAnim) }];

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#ffffffff' }}>
      {/* Header bar for title and actions */}
      <View style={styles.headerBar} accessibilityRole="header">
        <Text style={styles.headerTitleText} numberOfLines={1}>{layout?.name || 'Parking Layout'}</Text>
        <View style={styles.headerActions}>
          
          <TouchableOpacity onPress={() => setLegendVisible(v => !v)} accessibilityLabel="Toggle legend" style={styles.iconButton}>
            <MaterialCommunityIcons name={legendVisible ? 'eye' : 'eye-off'} size={20} color="#111" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setAssignedOnly(v => !v)} accessibilityLabel="Toggle assigned-only" style={styles.iconButton}>
            <MaterialCommunityIcons name={assignedOnly ? 'car-arrow-right' : 'car-off'} size={20} color="#111" />
          </TouchableOpacity>
        </View>
      </View>
      {loading ? <ActivityIndicator style={{ marginTop: 20 }} /> : (
        <PinchGestureHandler onGestureEvent={onPinchEvent} onHandlerStateChange={onPinchStateChange}>
          <Animated.View style={{ flex: 1 }}>
            <PanGestureHandler onGestureEvent={onPanEvent} onHandlerStateChange={onPanStateChange} minPointers={1} maxPointers={2}>
              <Animated.View style={{ flex: 1 }}>
                <ScrollView horizontal contentContainerStyle={{ padding: 0, flex: 1 }} scrollEnabled={false} style={{ flex: 1 }}>
                  <Animated.View style={{ width: canvasSize.w, height: canvasSize.h, backgroundColor: '#f8fafc', transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale: Animated.multiply(scale, fitScaleAnim) }] }}>
                    {bgImage ? (
                      <ImageBackground source={{ uri: bgImage }} style={{ width: canvasSize.w, height: canvasSize.h }} resizeMode="contain">
                        {/* render lines */}
                        {(layout?.layout_data?.lines || []).map((ln: any, idx: number) => {
                          const x1 = (ln.x1 || ln.x1_coordinate || 0);
                          const y1 = (ln.y1 || ln.y1_coordinate || 0);
                          const x2 = (ln.x2 || ln.x2_coordinate || 0);
                          const y2 = (ln.y2 || ln.y2_coordinate || 0);
                          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
                          return <View key={`line-${idx}`} style={[styles.line, { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.sqrt((x2-x1)*(x2-x1)+(y2-y1)*(y2-y1)), transform: [{ rotate: `${angle}deg` }] }]} />;
                        })}

                        {/* texts */}
                        {(layout?.layout_data?.texts || []).map((t: any, i: number) => {
                          const x = (t.x || t.position_x || 0);
                          const y = (t.y || t.position_y || 0);
                          const rot = t.rotation || 0;
                          return (
                            <View key={`txt-${i}`} style={[styles.textWrap, { left: x, top: y, transform: [{ rotate: `${rot}deg` }] }] }>
                              <Text style={{ fontSize: t.size || 12, color: t.color || '#000' }}>{t.text}</Text>
                            </View>
                          );
                        })}

                        {/* slots */}
                        {slots.filter(s => !assignedOnly || assignmentBySlot[String(s.id)]).map(s => {
                          const left = s.position_x;
                          const top = s.position_y;
                          const w = Math.max(8, s.width);
                          const h = Math.max(8, s.height);
                          const rot = s.rotation || 0;
                          const assigned = assignmentBySlot[String(s.id)];
                          // determine effective status. If assignment exists and its status is 'completed',
                          // treat it as available for coloring purposes.
                          const rawStatus = assigned ? (assigned.status || 'occupied') : (s.space_status || 'available');
                          const status = (rawStatus === 'completed') ? 'available' : rawStatus;
                          // mark as actively assigned only when there's an assignment that is not 'completed'
                          const assignedActive = !!assigned && String(rawStatus) !== 'completed';
                          // prefer assignedActive slots to show as occupied (red) by default
                          let fill = assignedActive ? '#b91c1c' : (status === 'reserved' ? '#b45309' : '#047857');
                          // respect explicit metadata override if provided
                          if (s.metadata && s.metadata.fill && s.metadata.override_color === true) {
                            fill = s.metadata.fill;
                          }
                          const textColor = s.metadata?.textColor || '#ffffff';
                          const vehicleType = assigned?.vehicle_type || s.space_type || 'car';
                          const iconName = assigned ? (vehicleType.toLowerCase().includes('motor') ? 'motorbike' : 'car') : null;
                          const isHighlighted = String(s.id) === String(highlightSlotId) || (selectedSlot && String(s.id) === String(selectedSlot.id));
                          const isUserSlot = String(s.id) === String(highlightSlotId);
                          const SlotComponent: any = isHighlighted ? AnimatedPressable : Pressable;
                          // combine rotate and pulse scale so rotation is preserved when animating
                          const transformArray: any[] = [{ rotate: `${rot}deg` }];
                          if (isHighlighted) transformArray.push({ scale: pulseAnim });
                          const slotStyle = [styles.slot, { left, top, width: w, height: h, backgroundColor: fill, transform: transformArray }, isHighlighted ? styles.highlightedSlot : {}];
                          return (
                            <SlotComponent key={`slot-${s.id}`} onPress={() => handleSlotPress(s)} style={slotStyle}>
                              <Text style={{ color: textColor, fontWeight: '700' }}>{s.space_number}</Text>
                              {iconName ? <MaterialCommunityIcons name={iconName as any} size={18} color={textColor} style={{ marginTop: 4 }} accessibilityLabel={vehicleType} /> : null}
                              {/* assigned badge only for active assignments (completed assignments are treated as available) */}
                              {assignedActive ? (
                                <View style={styles.assignedBadge} pointerEvents="none">
                                  <Text style={styles.assignedBadgeText}>{isUserSlot ? 'YOU' : 'A'}</Text>
                                </View>
                              ) : null}
                            </SlotComponent>
                          );
                        })}

                        {/* tooltip intentionally rendered via overlay (below) so it stays above slots */}
                      </ImageBackground>
                    ) : (
                      <View style={{ width: canvasSize.w, height: canvasSize.h }}>
                        {/* render lines */}
                        {(layout?.layout_data?.lines || []).map((ln: any, idx: number) => {
                          const x1 = (ln.x1 || ln.x1_coordinate || 0);
                          const y1 = (ln.y1 || ln.y1_coordinate || 0);
                          const x2 = (ln.x2 || ln.x2_coordinate || 0);
                          const y2 = (ln.y2 || ln.y2_coordinate || 0);
                          const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
                          return <View key={`line-${idx}`} style={[styles.line, { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.sqrt((x2-x1)*(x2-x1)+(y2-y1)*(y2-y1)), transform: [{ rotate: `${angle}deg` }] }]} />;
                        })}

                        {/* texts */}
                        {(layout?.layout_data?.texts || []).map((t: any, i: number) => {
                          const x = (t.x || t.position_x || 0);
                          const y = (t.y || t.position_y || 0);
                          const rot = t.rotation || 0;
                          return (
                            <View key={`txt-${i}`} style={[styles.textWrap, { left: x, top: y, transform: [{ rotate: `${rot}deg` }] }] }>
                              <Text style={{ fontSize: t.size || 12, color: t.color || '#000' }}>{t.text}</Text>
                            </View>
                          );
                        })}

                        {/* slots */}
                        {slots.filter(s => !assignedOnly || assignmentBySlot[String(s.id)]).map(s => {
                          const left = s.position_x;
                          const top = s.position_y;
                          const w = Math.max(8, s.width);
                          const h = Math.max(8, s.height);
                          const rot = s.rotation || 0;
                          const assigned = assignmentBySlot[String(s.id)];
                          // assignmentBySlot only contains active assignments (completed filtered out),
                          // so assigned variable here indicates an active assignment
                          const status = assigned ? (assigned.status || 'occupied') : (s.space_status || 'available');
                          const fill = assigned ? '#b91c1c' : (status === 'reserved' ? '#b45309' : '#047857');
                          if (s.metadata && s.metadata.fill && s.metadata.override_color === true) {
                            // metadata override still respected
                            // but do not show assignment visuals if assignment is completed (filtered earlier)
                            // since assigned would be falsy for completed ones, this block only applies when client explicitly overrides
                            // keep fill assignment
                            // (no-op besides assigning fill)
                          }
                          const textColor = s.metadata?.textColor || '#ffffff';
                          const vehicleType = assigned?.vehicle_type || s.space_type || 'car';
                          const iconName = assigned ? (vehicleType.toLowerCase().includes('motor') ? 'motorbike' : 'car') : null;
                          return (
                            <Pressable key={`slot-${s.id}`} onPress={() => handleSlotPress(s)} style={[styles.slot, { left, top, width: w, height: h, backgroundColor: fill, transform: [{ rotate: `${rot}deg` }] }] }>
                              <Text style={{ color: textColor, fontWeight: '700' }}>{s.space_number}</Text>
                              {iconName ? <MaterialCommunityIcons name={iconName as any} size={18} color={textColor} style={{ marginTop: 4 }} accessibilityLabel={vehicleType} /> : null}
                            </Pressable>
                          );
                        })}

                        {/* tooltip intentionally rendered via overlay (below) so it stays above slots */}
                      </View>
                    )}
                  </Animated.View>
                </ScrollView>
              </Animated.View>
            </PanGestureHandler>
          </Animated.View>
        </PinchGestureHandler>
      )}
      {/* Legend overlay */}
      {legendVisible ? (
        <View style={styles.legendBox} accessibilityLabel="Legend">
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={[styles.legendSwatch, { backgroundColor: '#047857' }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 12 }}>
            <View style={[styles.legendSwatch, { backgroundColor: '#b91c1c' }]} />
            <Text style={styles.legendText}>Assigned</Text>
          </View>
        </View>
      ) : null}
      {/* Collapsible Sidebar */}
      {sidebarVisible && (
        <View style={styles.sidebar}>
          {/* Sidebar Header */}
          <View style={styles.sidebarHeader}>
            <Text style={styles.sidebarTitle}>Slot Details</Text>
            <TouchableOpacity onPress={() => setSidebarVisible(false)} style={styles.collapseButton}>
              <MaterialCommunityIcons name="chevron-left" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Slot Information */}
          {selectedSlot ? (
            <View style={styles.slotInfo}>
              <Text style={styles.slotNumber}>{selectedSlot.space_number}</Text>
              
              {assignmentBySlot[String(selectedSlot.id)] ? (
                <View style={styles.assignmentInfo}>
                  <View style={styles.infoRow}>
                    <MaterialCommunityIcons name="car" size={16} color="#fff" />
                    <Text style={styles.infoLabel}>Plate:</Text>
                    <Text style={styles.infoValue}>{assignmentBySlot[String(selectedSlot.id)].vehicle_plate || '—'}</Text>
                  </View>
                  
                  <View style={styles.infoRow}>
                    <MaterialCommunityIcons name="car-side" size={16} color="#fff" />
                    <Text style={styles.infoLabel}>Type:</Text>
                    <Text style={styles.infoValue}>{assignmentBySlot[String(selectedSlot.id)].vehicle_type || '—'}</Text>
                  </View>
                  
                  <View style={styles.infoRow}>
                    <MaterialCommunityIcons name="information" size={16} color="#fff" />
                    <Text style={styles.infoLabel}>Status:</Text>
                    <Text style={styles.infoValue}>{assignmentBySlot[String(selectedSlot.id)].status || '—'}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.availableInfo}>
                  <MaterialCommunityIcons name="check-circle" size={24} color="#047857" />
                  <Text style={styles.availableText}>Available</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.noSelection}>
              <MaterialCommunityIcons name="cursor-pointer" size={48} color="#666" />
              <Text style={styles.noSelectionText}>Tap a parking slot to view details</Text>
            </View>
          )}
        </View>
      )}
      
      {/* Sidebar toggle button when collapsed */}
      {!sidebarVisible && (
        <TouchableOpacity style={styles.sidebarToggle} onPress={() => setSidebarVisible(true)}>
          <MaterialCommunityIcons name="chevron-right" size={20} color="#fff" />
        </TouchableOpacity>
      )}
      <View style={styles.footerBar}>
        <Text style={styles.footerText}>Tip: use pinch to zoom, drag to pan. Tap a slot for details.</Text>
      </View>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  slot: {
    marginTop: 30,
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    padding: 4,
    overflow: 'hidden'
  },
  sidebar: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    width: '15%',
    backgroundColor: '#1a1a1a',
    borderRightWidth: 1,
    borderRightColor: '#333',
    flexDirection: 'column',
    zIndex: 10,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 8
  },
  sidebarHeader: {
    backgroundColor: '#2a2a2a',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  sidebarTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff'
  },
  collapseButton: {
    padding: 4,
    borderRadius: 4,
    backgroundColor: '#4a4a4a'
  },
  sidebarToggle: {
    position: 'absolute',
    top: 60,
    left: 0,
    padding: 8,
    backgroundColor: '#1a1a1a',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    zIndex: 5,
    elevation: 5
  },
  slotInfo: {
    flex: 1,
    padding: 12
  },
  slotNumber: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 12,
    textAlign: 'center'
  },
  assignmentInfo: {
    gap: 8
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  infoLabel: {
    fontSize: 11,
    color: '#ccc',
    minWidth: 35
  },
  infoValue: {
    fontSize: 11,
    color: '#fff',
    fontWeight: '600',
    flex: 1,
    flexWrap: 'wrap'
  },
  availableInfo: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20
  },
  availableText: {
    fontSize: 14,
    color: '#047857',
    fontWeight: '600',
    marginTop: 6
  },
  noSelection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8
  },
  noSelectionText: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginTop: 8
  },
  line: {
    position: 'absolute',
    height: 2,
    backgroundColor: '#cbd5e1',
    borderRadius: 2
  },
  textWrap: {
    position: 'absolute'
  }
  ,
  highlightedSlot: {
    borderWidth: 3,
    borderColor: '#FFD54F',
    shadowColor: '#FFD54F',
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 8
  }
  ,
  assignedBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#fff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    elevation: 6,
  },
  assignedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#b91c1c'
  }
  ,headerBar: {
    height: 56,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    alignItems: 'center',
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  headerTitleText: { fontSize: 16, fontWeight: '700', color: '#111', flex: 1, marginRight: 8 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { padding: 8, marginLeft: 6, borderRadius: 8 },
  footerBar: { padding: 12, borderTopWidth: 1, borderTopColor: '#f0f0f0', backgroundColor: '#fff' },
  footerText: { color: '#e6e6e6', fontSize: 12 },
  canvasBackdrop: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(11,18,32,0.6)'
  },
  legendBox: {
    position: 'absolute',
    right: 12,
    top: 72,
    backgroundColor: 'rgba(255,255,255,0.92)',
    padding: 8,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 12
  },
  legendSwatch: { width: 16, height: 12, borderRadius: 2, marginRight: 6 },
  legendText: { fontSize: 12, color: '#111', marginRight: 8 }
});

export default ParkingAssignmentPage;
