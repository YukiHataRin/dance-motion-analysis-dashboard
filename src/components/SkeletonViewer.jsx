import React, { useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Grid, Environment } from '@react-three/drei';
import * as THREE from 'three';

const H36M_BONES = [
    [0, 1], [1, 2], [2, 3], // Right Leg
    [0, 4], [4, 5], [5, 6], // Left Leg
    [0, 7], [7, 8], [8, 9], [9, 10], // Spine & Head
    [8, 11], [11, 12], [12, 13], // Left Arm
    [8, 14], [14, 15], [15, 16] // Right Arm
];

const Skeleton = ({ joints }) => {
    const lineRef = useRef();
    const sphereRefs = useRef([]);

    // Front facing means Z should be inverted if it was facing negative Z
    const mapCoords = (p) => [p[0], p[2], -p[1]];

    useEffect(() => {
        if (!lineRef.current) return;
        const positions = [];
        H36M_BONES.forEach(bone => {
            const p1 = mapCoords(joints[bone[0]]);
            const p2 = mapCoords(joints[bone[1]]);
            positions.push(...p1, ...p2);
        });
        lineRef.current.geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        
        joints.forEach((posRaw, idx) => {
            if (sphereRefs.current[idx]) {
                const pos = mapCoords(posRaw);
                sphereRefs.current[idx].position.set(...pos);
            }
        });
    }, [joints]);

    return (
        <group>
            {Array(17).fill(0).map((_, idx) => (
                <mesh key={idx} ref={el => sphereRefs.current[idx] = el}>
                    <sphereGeometry args={[0.015, 12, 12]} />
                    <meshStandardMaterial color={idx === 0 ? "#F59E0B" : "#cbd5e1"} />
                </mesh>
            ))}
            <lineSegments ref={lineRef}>
                <lineBasicMaterial color="#3B82F6" linewidth={2} />
            </lineSegments>
        </group>
    );
};

const MetricVisualizer = ({ joints, activeMetric, metricData }) => {
    if (!activeMetric || !metricData || !joints.length) return null;

    const mapCoords = (p) => [p[0], p[2], -p[1]];

    const JOINT_MASS_WEIGHTS = {
        0: 0.1, 1: 0.1, 2: 0.05, 3: 0.02, 4: 0.1, 5: 0.05, 6: 0.02,
        7: 0.2, 8: 0.05, 9: 0.06, 10: 0.05, 11: 0.05, 12: 0.03, 13: 0.02,
        14: 0.05, 15: 0.03, 16: 0.02
    };
    let totalMass = 0;
    for (let w of Object.values(JOINT_MASS_WEIGHTS)) totalMass += w;
    let com = [0, 0, 0];
    joints.forEach((p, j) => {
        com[0] += p[0] * (JOINT_MASS_WEIGHTS[j] / totalMass);
        com[1] += p[1] * (JOINT_MASS_WEIGHTS[j] / totalMass);
        com[2] += p[2] * (JOINT_MASS_WEIGHTS[j] / totalMass);
    });
    const comMapped = mapCoords(com);

    const leftJoints = [4, 5, 6, 11, 12, 13];
    const rightJoints = [1, 2, 3, 14, 15, 16];

    switch (activeMetric) {
        case 'Volume':
        case 'EnergyFlow': {
            const val = metricData[activeMetric] || 0;
            const scale = activeMetric === 'Volume' ?
                Math.pow(val, 1 / 3) * 0.4 :
                Math.sqrt(val) * 0.15 + 0.05;
            return (
                <mesh position={comMapped}>
                    <sphereGeometry args={[Math.max(0.02, Math.min(1.0, scale)), 32, 32]} />
                    <meshStandardMaterial color={activeMetric === 'Volume' ? '#60A5FA' : '#FBBF24'} transparent opacity={0.6} emissive={activeMetric === 'Volume' ? '#3B82F6' : '#F59E0B'} emissiveIntensity={0.5} />
                </mesh>
            );
        }
        case 'CoMHeight':
        case 'PosturalSway': {
            const bos = [(joints[3][0] + joints[6][0]) / 2, (joints[3][1] + joints[6][1]) / 2, (joints[3][2] + joints[6][2]) / 2];
            const bosMapped = mapCoords(bos);
            const groundCom = [comMapped[0], bosMapped[1], comMapped[2]];

            let points = [];
            points.push(new THREE.Vector3(...comMapped));
            points.push(new THREE.Vector3(...groundCom));
            const geom = new THREE.BufferGeometry().setFromPoints(points);

            let swayPoints = [];
            swayPoints.push(new THREE.Vector3(...groundCom));
            swayPoints.push(new THREE.Vector3(...bosMapped));
            const swayGeom = new THREE.BufferGeometry().setFromPoints(swayPoints);

            return (
                <group>
                    <mesh position={comMapped}>
                        <sphereGeometry args={[0.04, 16, 16]} />
                        <meshStandardMaterial color="#A78BFA" emissive="#8B5CF6" emissiveIntensity={0.5} />
                    </mesh>
                    <lineSegments>
                        <bufferGeometry attach="geometry" {...geom} />
                        <lineBasicMaterial attach="material" color="#A78BFA" linewidth={3} />
                    </lineSegments>
                    {activeMetric === 'PosturalSway' && (
                        <group>
                            <mesh position={bosMapped}>
                                <sphereGeometry args={[0.03, 16, 16]} />
                                <meshStandardMaterial color="#F87171" emissive="#EF4444" emissiveIntensity={0.5} />
                            </mesh>
                            <lineSegments>
                                <bufferGeometry attach="geometry" {...swayGeom} />
                                <lineBasicMaterial attach="material" color="#F87171" linewidth={4} />
                            </lineSegments>
                        </group>
                    )}
                </group>
            );
        }
        case 'LeftAngularIntensity':
        case 'RightAngularIntensity': {
            const isLeft = activeMetric === 'LeftAngularIntensity';
            const hlJoints = isLeft ? leftJoints : rightJoints;
            const color = isLeft ? '#F472B6' : '#22D3EE';
            const emissive = isLeft ? '#EC4899' : '#06B6D4';
            let radius = (metricData[activeMetric] || 0) * 0.02;
            radius = Math.max(0.015, Math.min(0.08, radius));

            return (
                <group>
                    {hlJoints.map(j => (
                        <mesh key={j} position={mapCoords(joints[j])}>
                            <sphereGeometry args={[radius + 0.01, 16, 16]} />
                            <meshStandardMaterial color={color} transparent opacity={0.8} emissive={emissive} emissiveIntensity={0.6} />
                        </mesh>
                    ))}
                </group>
            );
        }
        case 'SyncCorrelation': {
            const val = metricData.SyncCorrelation || 0;
            // green if > 0 (sync), red if < 0 (anti-sync)
            const color = val > 0 ? '#34D399' : '#F87171';
            const emissive = val > 0 ? '#10B981' : '#EF4444';
            const opacity = Math.abs(val) * 0.8 + 0.2;

            return (
                <group>
                    {[...leftJoints, ...rightJoints].map(j => (
                        <mesh key={j} position={mapCoords(joints[j])}>
                            <sphereGeometry args={[0.035, 16, 16]} />
                            <meshStandardMaterial color={color} transparent opacity={opacity} emissive={emissive} emissiveIntensity={0.5} />
                        </mesh>
                    ))}
                </group>
            );
        }
        case 'TransitionTorque':
        case 'Jerk': {
            // Highlight root and extremities
            const val = metricData[activeMetric] || 0;
            const hlColor = activeMetric === 'Jerk' ? '#2DD4BF' : '#818CF8';
            const emissive = activeMetric === 'Jerk' ? '#14B8A6' : '#6366F1';
            const factor = activeMetric === 'Jerk' ? val * 0.5 : val * 0.05;
            const radius = Math.max(0.02, Math.min(0.08, factor));
            const activeJoints = [0, 3, 6, 13, 16]; // Root, ankles, wrists

            return (
                <group>
                    {activeJoints.map(j => (
                        <mesh key={j} position={mapCoords(joints[j])}>
                            <sphereGeometry args={[radius, 16, 16]} />
                            <meshStandardMaterial color={hlColor} transparent opacity={0.8} emissive={emissive} emissiveIntensity={0.6} />
                        </mesh>
                    ))}
                </group>
            );
        }
        default:
            return null;
    }
};

const SkeletonViewer = ({ framesData, currentFrame, activeMetric, currentMetricData }) => {
    const frameData = framesData[currentFrame] || framesData[0];
    const joints = frameData?.joints || Array(17).fill([0, 0, 0]);

    return (
        <div className="w-full h-[400px] bg-panel rounded-xl overflow-hidden shadow-lg border border-border/50 relative">
            <Canvas camera={{ position: [0, 1, 3], fov: 50 }} gl={{ alpha: true }}>
                <ambientLight intensity={0.5} />
                <directionalLight position={[10, 10, 5]} intensity={1} />
                <Skeleton joints={joints} />
                <MetricVisualizer joints={joints} activeMetric={activeMetric} metricData={currentMetricData} />

                <OrbitControls makeDefault enablePan={true} enableZoom={true} target={[0, 0.5, 0]} />
                <Grid infiniteGrid cellSize={0.5} cellThickness={0.5} cellColor="#334155" sectionSize={2} sectionThickness={1} sectionColor="#475569" fadeDistance={10} fadeStrength={1} />
            </Canvas>
            <div className="absolute bottom-4 left-4 bg-background/60 px-3 py-1 rounded text-xs font-mono text-cta border border-border">
                影格：{currentFrame}
            </div>
        </div>
    );
};

export default SkeletonViewer;
