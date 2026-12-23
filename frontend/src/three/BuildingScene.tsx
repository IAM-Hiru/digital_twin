import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Grid, Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { AlertItem, Room, VirtualDevice } from "../types/bms";

export type TwinColorMode = "status" | "temperature" | "energy" | "occupancy";
export type CameraPreset = "iso" | "top" | "front" | "focus";

interface BuildingSceneProps {
  rooms: Room[];
  devices: VirtualDevice[];
  alerts: AlertItem[];
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string) => void;
  activeFloor: number | "all";
  explodeGap: number;
  colorMode: TwinColorMode;
  showLabels: boolean;
  showShell: boolean;
  autoOrbit: boolean;
  daylight: boolean;
  cameraPreset: CameraPreset;
  resetSignal: number;
}

function getRoomFillColor(room: Room, mode: TwinColorMode): string {
  if (room.fire_detected) return "#f43f5e";

  if (mode === "status") {
    switch (room.status) {
      case "critical":
        return "#f43f5e";
      case "warning":
        return "#f59e0b";
      case "elevated":
        return "#e6a23c";
      default:
        return "#2dd4bf";
    }
  }

  if (mode === "temperature") {
    if (room.temperature >= 28) return "#f43f5e";
    if (room.temperature >= 25.5) return "#f59e0b";
    if (room.temperature >= 22.5) return "#2dd4bf";
    return "#60a5fa";
  }

  if (mode === "energy") {
    if (room.energy_kw >= 5.0) return "#f43f5e";
    if (room.energy_kw >= 3.2) return "#e6a23c";
    if (room.energy_kw >= 1.5) return "#2dd4bf";
    return "#3f3f46";
  }

  const ratio = room.occupancy / Math.max(1, room.capacity);
  if (room.occupancy === 0) return "#27272a";
  if (ratio >= 0.75) return "#f59e0b";
  if (ratio >= 0.35) return "#2dd4bf";
  return "#e6a23c";
}

const CameraController: React.FC<{
  activeFloor: number | "all";
  explodeGap: number;
  cameraPreset: CameraPreset;
  selectedRoom: Room | null;
  autoOrbit: boolean;
  resetSignal: number;
}> = ({ activeFloor, explodeGap, cameraPreset, selectedRoom, autoOrbit, resetSignal }) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const isCompactViewport = size.width < 640;
  const targetPos = useRef(new THREE.Vector3(isCompactViewport ? 34 : 24, isCompactViewport ? 24 : 18, isCompactViewport ? 35 : 25));
  const targetLook = useRef(new THREE.Vector3(0, 5.5, 0));
  const animating = useRef(false);
  const selectedRoomRef = useRef<Room | null>(selectedRoom);
  selectedRoomRef.current = selectedRoom;
  const explodeGapRef = useRef<number>(explodeGap);
  explodeGapRef.current = explodeGap;
  const selectedRoomId = selectedRoom?.id ?? null;
  const prevPresetTrigger = useRef({ activeFloor, cameraPreset, resetSignal });

  useEffect(() => {
    const prev = prevPresetTrigger.current;
    const explicitViewChange =
      prev.activeFloor !== activeFloor ||
      prev.cameraPreset !== cameraPreset ||
      prev.resetSignal !== resetSignal;
    prevPresetTrigger.current = { activeFloor, cameraPreset, resetSignal };

    // Clicking a different room should NOT yank the user's rotated camera unless in Focus mode
    if (!explicitViewChange && cameraPreset !== "focus") {
      return;
    }

    const gap = explodeGapRef.current;
    const floorMidOffset = gap * 1.1;
    const room = selectedRoomRef.current;

    if (cameraPreset === "focus" && room) {
      const { x, y, z } = room.spatial;
      const roomY = y + (room.floor - 1) * gap;
      targetLook.current.set(x, roomY, z);
      targetPos.current.set(x + (x >= 0 ? 9 : -9), roomY + 7.5, z + (z >= 0 ? 10 : -10));
      animating.current = true;
      return;
    }

    if (cameraPreset === "top") {
      const yFocus = activeFloor === "all" ? 5.5 : (activeFloor - 1) * (4.0 + gap) + 1.8;
      targetPos.current.set(0.01, 34 + gap * 1.5, 0.01);
      targetLook.current.set(0, yFocus, 0);
      animating.current = true;
      return;
    }

    if (cameraPreset === "front") {
      const yFocus = activeFloor === "all" ? 5.5 + floorMidOffset : (activeFloor - 1) * (4.0 + gap) + 1.8;
      targetPos.current.set(0, yFocus + 2.0, 31);
      targetLook.current.set(0, yFocus, 0);
      animating.current = true;
      return;
    }

    if (activeFloor === "all") {
      const scale = isCompactViewport ? 1.42 : 1.0;
      targetPos.current.set(24 * scale, (18 + gap * 1.35) * scale, 25 * scale);
      targetLook.current.set(0, 5.5 + gap, 0);
    } else {
      const scale = isCompactViewport ? 1.32 : 1.0;
      const yCenter = (activeFloor - 1) * (4.0 + gap) + 1.8;
      targetPos.current.set(17 * scale, yCenter + 11.5 * scale, 18 * scale);
      targetLook.current.set(0, yCenter, 0);
    }
    animating.current = true;
  }, [activeFloor, cameraPreset, selectedRoomId, resetSignal, isCompactViewport]);

  useFrame((_, delta) => {
    if (!animating.current || !controlsRef.current) return;
    const step = Math.min(1, delta * 4.8);
    camera.position.lerp(targetPos.current, step);
    controlsRef.current.target.lerp(targetLook.current, step);
    controlsRef.current.update();
    if (camera.position.distanceTo(targetPos.current) < 0.08) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      autoRotate={autoOrbit}
      autoRotateSpeed={0.7}
      minDistance={8}
      maxDistance={75}
      maxPolarAngle={Math.PI / 2 - 0.04}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
};

const SpinningFanBlade: React.FC<{ active: boolean; position: [number, number, number]; color?: string }> = ({
  active,
  position,
  color = "#2dd4bf",
}) => {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (active && ref.current) {
      ref.current.rotation.y += delta * 9.0;
    }
  });
  return (
    <group ref={ref} position={position}>
      <mesh>
        <boxGeometry args={[0.75, 0.05, 0.12]} />
        <meshStandardMaterial
          color={active ? color : "#52525b"}
          emissive={active ? color : "#000000"}
          emissiveIntensity={active ? 0.55 : 0}
        />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]}>
        <boxGeometry args={[0.75, 0.05, 0.12]} />
        <meshStandardMaterial
          color={active ? color : "#52525b"}
          emissive={active ? color : "#000000"}
          emissiveIntensity={active ? 0.55 : 0}
        />
      </mesh>
    </group>
  );
};

const AlertBeacon: React.FC<{
  severity: "warning" | "critical";
  fire: boolean;
  position: [number, number, number];
}> = ({ severity, fire, position }) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (ringRef.current) {
      const s = 1 + 0.35 * Math.sin(t * (fire ? 7.0 : 3.5));
      ringRef.current.scale.set(s, s, 1);
    }
    if (orbRef.current) {
      orbRef.current.position.y = position[1] + 0.25 * Math.sin(t * 4.0);
    }
  });

  const color = severity === "critical" || fire ? "#f43f5e" : "#f59e0b";

  return (
    <group>
      <mesh ref={orbRef} position={position}>
        <octahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.65} />
      </mesh>
      <mesh ref={ringRef} position={[position[0], position[1] - 0.55, position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.65, 0.92, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.82} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

const Room3DNode: React.FC<{
  room: Room;
  devices: VirtualDevice[];
  hasAlert: boolean;
  alertSeverity: "warning" | "critical" | null;
  selected: boolean;
  dimmed: boolean;
  floorOffset: number;
  colorMode: TwinColorMode;
  showLabel: boolean;
  onSelect: (id: string) => void;
}> = ({
  room,
  devices,
  hasAlert,
  alertSeverity,
  selected,
  dimmed,
  floorOffset,
  colorMode,
  showLabel,
  onSelect,
}) => {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const targetY = room.spatial.y + floorOffset;

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, Math.min(1, delta * 6.5));
    }
  });

  const fillColor = getRoomFillColor(room, colorMode);
  const lightOn = devices.some((d) => d.type === "light" && d.is_on);
  const acOn = devices.some((d) => d.type === "ac" && d.is_on);
  const fanOrHvacOn = devices.some((d) => (d.type === "fan" || d.type === "hvac") && d.is_on);

  const { x, z, width, depth, height } = room.spatial;
  const opacity = dimmed ? 0.06 : selected ? 0.36 : hovered ? 0.28 : 0.17;

  return (
    <group ref={groupRef} position={[x, targetY, z]}>
      {/* Interactive Room Volume */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect(room.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "default";
        }}
      >
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial
          color={fillColor}
          transparent
          opacity={opacity}
          depthWrite={false}
          roughness={0.35}
          metalness={0.1}
        />
        <Edges
          scale={1.002}
          threshold={15}
          color={
            room.fire_detected
              ? "#fb7185"
              : selected
                ? "#f6c873"
                : hovered
                  ? "#fde68a"
                  : dimmed
                    ? "#27272a"
                    : "#52525b"
          }
        />
      </mesh>

      {/* Floor Zone Plate */}
      <mesh position={[0, -height / 2 + 0.04, 0]} receiveShadow>
        <boxGeometry args={[width - 0.16, 0.07, depth - 0.16]} />
        <meshStandardMaterial
          color={selected ? "#292012" : "#15171c"}
          emissive={room.fire_detected ? "#881337" : selected ? "#e6a23c" : fillColor}
          emissiveIntensity={selected ? 0.35 : dimmed ? 0.02 : 0.14}
          roughness={0.75}
        />
      </mesh>

      {/* Architectural Interior Cues */}
      {!dimmed && (
        <>
          {/* Glazed Doorway opening toward central corridor */}
          <mesh position={[0, -height / 2 + 1.05, z < 0 ? depth / 2 - 0.02 : -depth / 2 + 0.02]}>
            <boxGeometry args={[1.5, 2.0, 0.08]} />
            <meshStandardMaterial color="#e6a23c" transparent opacity={0.35} />
          </mesh>

          {/* Overhead Smart LED Strip */}
          <mesh position={[0, height / 2 - 0.18, 0]}>
            <boxGeometry args={[width * 0.54, 0.08, 0.45]} />
            <meshStandardMaterial
              color={lightOn ? "#fef3c7" : "#3f3f46"}
              emissive={lightOn ? "#fde68a" : "#000000"}
              emissiveIntensity={lightOn ? 1.4 : 0}
            />
          </mesh>

          {/* Wall-Mounted VRF AC Unit */}
          <mesh position={[width / 2 - 0.45, height / 2 - 0.65, 0]}>
            <boxGeometry args={[0.35, 0.42, 1.8]} />
            <meshStandardMaterial
              color="#27272a"
              emissive={acOn ? "#14b8a6" : "#000000"}
              emissiveIntensity={acOn ? 0.7 : 0}
            />
          </mesh>

          {/* Ceiling EC Fan / HVAC Rotor */}
          <SpinningFanBlade active={fanOrHvacOn} position={[-width * 0.22, height / 2 - 0.32, 0]} />

          {/* Zone-specific furniture silhouettes */}
          {room.zone === "critical" ? (
            [-2.2, 0, 2.2].map((rx) => (
              <mesh key={rx} position={[rx, -height / 2 + 0.95, 0]}>
                <boxGeometry args={[1.0, 1.75, 1.4]} />
                <meshStandardMaterial color="#18181b" emissive="#2dd4bf" emissiveIntensity={0.22} />
              </mesh>
            ))
          ) : room.zone === "meeting" ? (
            <mesh position={[0, -height / 2 + 0.45, 0]}>
              <boxGeometry args={[width * 0.45, 0.14, depth * 0.38]} />
              <meshStandardMaterial color="#27272a" roughness={0.5} />
            </mesh>
          ) : (
            [-width * 0.2, width * 0.2].map((dx) => (
              <mesh key={dx} position={[dx, -height / 2 + 0.42, 0]}>
                <boxGeometry args={[width * 0.26, 0.12, depth * 0.34]} />
                <meshStandardMaterial color="#27272a" roughness={0.6} />
              </mesh>
            ))
          )}

          {/* Virtual Sensor Node */}
          <mesh position={[0, 0.35, 0]}>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial color={fillColor} emissive={fillColor} emissiveIntensity={0.95} />
          </mesh>
        </>
      )}

      {/* Active Alert / Fire 3D Beacon */}
      {hasAlert && alertSeverity && !dimmed && (
        <AlertBeacon
          severity={alertSeverity}
          fire={room.fire_detected}
          position={[0, height / 2 + 0.7, 0]}
        />
      )}

      {/* Floating Tag (shown when Labels enabled OR hovering this room) */}
      {(showLabel || hovered) && !dimmed && (
        <Html
          position={[0, height / 2 + (hasAlert ? 1.55 : 0.45), 0]}
          center
          distanceFactor={24}
          style={{ pointerEvents: "none" }}
        >
          <div
            className={`whitespace-nowrap rounded border px-2 py-0.5 font-mono text-[10px] shadow-md backdrop-blur-md ${
              room.fire_detected
                ? "border-rose-500 bg-rose-950/90 text-rose-100"
                : selected
                  ? "border-amber-400 bg-[#17130A]/95 text-amber-200"
                  : hovered
                    ? "border-amber-300/70 bg-[#14161A]/95 text-zinc-100"
                    : "border-white/15 bg-[#101216]/85 text-zinc-200"
            }`}
          >
            <span className="font-semibold">{room.id}</span> · {room.temperature.toFixed(1)}°C ·{" "}
            {room.energy_kw.toFixed(1)}kW
          </div>
        </Html>
      )}
    </group>
  );
};

const StructuralFloorDeck: React.FC<{
  floor: number;
  baseY: number;
  floorOffset: number;
  dimmed: boolean;
  showShell: boolean;
}> = ({ floor, baseY, floorOffset, dimmed, showShell }) => {
  const ref = useRef<THREE.Group>(null);
  const targetY = baseY + floorOffset;
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, targetY, Math.min(1, delta * 6.5));
    }
  });

  return (
    <group ref={ref} position={[0, targetY, 0]}>
      {/* Main Structural Slab */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[24.4, 0.22, 16.4]} />
        <meshStandardMaterial
          color="#13151a"
          transparent={dimmed}
          opacity={dimmed ? 0.14 : 0.96}
          roughness={0.85}
          metalness={0.22}
        />
        <Edges color={dimmed ? "#27272a" : "#3f3f46"} />
      </mesh>

      {/* Central Corridor Spine */}
      {!dimmed && (
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[23.2, 0.04, 2.7]} />
          <meshStandardMaterial color="#1a1d24" emissive="#e6a23c" emissiveIntensity={0.07} />
        </mesh>
      )}

      {/* Perimeter Structural Columns + Optional Glass Curtain Wall */}
      {!dimmed &&
        [-11.9, -4.0, 4.0, 11.9].map((cx) =>
          [-7.9, 7.9].map((cz) => (
            <mesh key={`${floor}-${cx}-${cz}`} position={[cx, 1.8, cz]}>
              <boxGeometry args={[0.28, 3.6, 0.28]} />
              <meshStandardMaterial color="#52525b" metalness={0.6} roughness={0.35} />
            </mesh>
          ))
        )}

      {showShell && !dimmed && (
        <>
          <mesh position={[0, 1.8, -8.15]}>
            <boxGeometry args={[24.2, 3.5, 0.05]} />
            <meshStandardMaterial color="#27272a" transparent opacity={0.14} roughness={0.15} metalness={0.8} />
          </mesh>
          <mesh position={[0, 1.8, 8.15]}>
            <boxGeometry args={[24.2, 3.5, 0.05]} />
            <meshStandardMaterial color="#27272a" transparent opacity={0.14} roughness={0.15} metalness={0.8} />
          </mesh>
        </>
      )}
    </group>
  );
};

const RooftopMechanicalDeck: React.FC<{
  floorOffset: number;
  visible: boolean;
  totalEnergyKw: number;
}> = ({ floorOffset, visible, totalEnergyKw }) => {
  const ref = useRef<THREE.Group>(null);
  const targetY = 12.0 + floorOffset * 3;
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, targetY, Math.min(1, delta * 6.5));
    }
  });

  if (!visible) return null;

  return (
    <group ref={ref} position={[0, targetY, 0]}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[24.4, 0.24, 16.4]} />
        <meshStandardMaterial color="#101216" roughness={0.8} />
        <Edges color="#3f3f46" />
      </mesh>

      {/* Dual HVAC Chillers */}
      {[-6.5, -2.5].map((cx, i) => (
        <group key={i} position={[cx, 0.75, -3.5]}>
          <mesh>
            <boxGeometry args={[2.6, 1.2, 2.2]} />
            <meshStandardMaterial color="#27272a" metalness={0.45} roughness={0.45} />
            <Edges color="#52525b" />
          </mesh>
          <SpinningFanBlade active={totalEnergyKw > 4} position={[0, 0.7, 0]} color="#e6a23c" />
        </group>
      ))}

      {/* Rooftop Solar PV Array */}
      {[2.5, 6.2, 9.6].map((sx, idx) => (
        <mesh key={idx} position={[sx, 0.55, 2.5]} rotation={[-0.28, 0, 0]}>
          <boxGeometry args={[2.8, 0.08, 4.8]} />
          <meshStandardMaterial color="#18181b" emissive="#e6a23c" emissiveIntensity={0.18} metalness={0.75} roughness={0.2} />
          <Edges color="#e6a23c" />
        </mesh>
      ))}
    </group>
  );
};

export const BuildingScene: React.FC<BuildingSceneProps> = ({
  rooms,
  devices,
  alerts,
  selectedRoomId,
  onSelectRoom,
  activeFloor,
  explodeGap,
  colorMode,
  showLabels,
  showShell,
  autoOrbit,
  daylight,
  cameraPreset,
  resetSignal,
}) => {
  const devicesByRoom = useMemo(() => {
    const map: Record<string, VirtualDevice[]> = {};
    for (const d of devices) {
      if (!map[d.room_id]) map[d.room_id] = [];
      map[d.room_id].push(d);
    }
    return map;
  }, [devices]);

  const alertByRoom = useMemo(() => {
    const map: Record<string, "warning" | "critical"> = {};
    for (const a of alerts) {
      if (a.acknowledged) continue;
      if (a.severity === "critical") {
        map[a.room_id] = "critical";
      } else if (a.severity === "warning" && map[a.room_id] !== "critical") {
        map[a.room_id] = "warning";
      }
    }
    return map;
  }, [alerts]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || null,
    [rooms, selectedRoomId]
  );

  const totalEnergyKw = useMemo(() => rooms.reduce((acc, r) => acc + r.energy_kw, 0), [rooms]);

  const bgColor = daylight ? "#161920" : "#08090B";
  const initialCamPos: [number, number, number] =
    typeof window !== "undefined" && window.innerWidth < 640 ? [34, 24, 35] : [24, 18, 25];

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: initialCamPos, fov: 44, near: 0.2, far: 200 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[bgColor, 50, 110]} />

      <ambientLight intensity={daylight ? 1.05 : 0.65} />
      <directionalLight position={[22, 34, 18]} intensity={daylight ? 1.45 : 1.1} color="#fffbeb" />
      <pointLight position={[-18, 16, -14]} intensity={0.45} color="#2dd4bf" />

      <CameraController
        activeFloor={activeFloor}
        explodeGap={explodeGap}
        cameraPreset={cameraPreset}
        selectedRoom={selectedRoom}
        autoOrbit={autoOrbit}
        resetSignal={resetSignal}
      />

      <Grid
        position={[0, -0.15, 0]}
        args={[72, 72]}
        cellSize={2}
        cellThickness={0.45}
        cellColor={daylight ? "#27272a" : "#18181b"}
        sectionSize={8}
        sectionThickness={0.9}
        sectionColor={daylight ? "#3f3f46" : "#27272a"}
        fadeDistance={58}
      />

      {[1, 2, 3].map((f) => (
        <StructuralFloorDeck
          key={f}
          floor={f}
          baseY={(f - 1) * 4.0}
          floorOffset={(f - 1) * explodeGap}
          dimmed={activeFloor !== "all" && activeFloor !== f}
          showShell={showShell}
        />
      ))}

      <RooftopMechanicalDeck
        floorOffset={explodeGap}
        visible={activeFloor === "all" || activeFloor === 3}
        totalEnergyKw={totalEnergyKw}
      />

      {rooms.map((room) => {
        const floorOffset = (room.floor - 1) * explodeGap;
        const dimmed = activeFloor !== "all" && activeFloor !== room.floor;
        const alertSev = alertByRoom[room.id] || (room.fire_detected ? "critical" : null);
        return (
          <Room3DNode
            key={room.id}
            room={room}
            devices={devicesByRoom[room.id] || []}
            hasAlert={Boolean(alertSev)}
            alertSeverity={alertSev}
            selected={selectedRoomId === room.id}
            dimmed={dimmed}
            floorOffset={floorOffset}
            colorMode={colorMode}
            showLabel={showLabels}
            onSelect={onSelectRoom}
          />
        );
      })}
    </Canvas>
  );
};
