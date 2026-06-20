import qhull from 'quickhull3d';
import {
    vectorSub, norm, normalize, angleBetweenUnits,
    crossProduct, dotProduct, movingAverage, rollingPearson,
    vectorAdd, vectorMul
} from './mathUtils';

const FPS = 30.0;
const DT = 1.0 / FPS;

const LIMBS = {
    LeftLeg: [[4, 5], [5, 6]],
    RightLeg: [[1, 2], [2, 3]],
    LeftArm: [[11, 12], [12, 13]],
    RightArm: [[14, 15], [15, 16]],
    Trunk: [[0, 7], [7, 8], [8, 9]]
};

const LIMB_WEIGHTS = {
    LeftLeg: 0.15,
    RightLeg: 0.15,
    LeftArm: 0.1,
    RightArm: 0.1,
    Trunk: 0.5
};

const JOINT_MASS_WEIGHTS = {
    0: 0.1, 1: 0.1, 2: 0.05, 3: 0.02, 4: 0.1, 5: 0.05, 6: 0.02,
    7: 0.2, 8: 0.05, 9: 0.06, 10: 0.05, 11: 0.05, 12: 0.03, 13: 0.02,
    14: 0.05, 15: 0.03, 16: 0.02
};

const calculateHullVolume = (points) => {
    try {
        const validPoints = points.filter(p => norm(p) > 0.001);
        if (validPoints.length < 4) return 0;
        const faces = qhull(validPoints);
        let volume = 0;
        for (let f of faces) {
            const [p1, p2, p3] = [validPoints[f[0]], validPoints[f[1]], validPoints[f[2]]];
            volume += dotProduct(p1, crossProduct(p2, p3)) / 6.0;
        }
        return Math.abs(volume);
    } catch (e) {
        return 0; // colinear points or other qhull error
    }
};

export const calculateMetrics = (framesData, params) => {
    const n = framesData.length;
    const { rollingWindow = 30, smoothing = 5 } = params;

    const positions = framesData.map(f => f.joints);

    // Per-limb angular velocities (omega)
    const omegas = {};
    const omegasL = new Array(n).fill(0);
    const omegasR = new Array(n).fill(0);
    const energyFlow = new Array(n).fill(0);

    // 1 & 6. Energy Flow and L/R Intensity
    for (let group in LIMBS) {
        const segments = LIMBS[group];
        const weight = LIMB_WEIGHTS[group];

        segments.forEach((seg, sIdx) => {
            const key = `${group}_${sIdx}`;
            omegas[key] = new Array(n).fill(0);

            for (let t = 1; t < n; t++) {
                const p1_prev = positions[t - 1][seg[0]], p2_prev = positions[t - 1][seg[1]];
                const p1_curr = positions[t][seg[0]], p2_curr = positions[t][seg[1]];

                const v_prev = normalize(vectorSub(p2_prev, p1_prev));
                const v_curr = normalize(vectorSub(p2_curr, p1_curr));

                const theta = angleBetweenUnits(v_prev, v_curr);
                const omega = theta / DT;
                omegas[key][t] = omega;

                energyFlow[t] += weight * (omega * omega);

                if (group.includes('Left')) omegasL[t] += omega;
                if (group.includes('Right')) omegasR[t] += omega;
            }
            omegas[key][0] = omegas[key][1] || 0;
            energyFlow[0] = energyFlow[1] || 0;
            omegasL[0] = omegasL[1] || 0;
            omegasR[0] = omegasR[1] || 0;
        });
    }

    // 7. Pearson Correlation (Sync)
    const syncPearson = rollingPearson(omegasL, omegasR, rollingWindow);

    // 8 & 9. Torque and Jerk
    const torque = new Array(n).fill(0);
    const jerk = new Array(n).fill(0);

    for (let group in LIMBS) {
        const segments = LIMBS[group];
        const weight = LIMB_WEIGHTS[group];

        segments.forEach((seg, sIdx) => {
            const key = `${group}_${sIdx}`;
            const omega = omegas[key];
            const alpha = new Array(n).fill(0);
            const j_val = new Array(n).fill(0);

            for (let t = 1; t < n - 1; t++) {
                alpha[t] = (omega[t + 1] - omega[t - 1]) / (2 * DT);
            }
            alpha[0] = alpha[1] || 0;
            alpha[n - 1] = alpha[n - 2] || 0;

            for (let t = 1; t < n - 1; t++) {
                j_val[t] = (alpha[t + 1] - alpha[t - 1]) / (2 * DT);
            }
            j_val[0] = j_val[1] || 0;
            j_val[n - 1] = j_val[n - 2] || 0;

            for (let t = 0; t < n; t++) {
                torque[t] += weight * Math.abs(alpha[t]);
                jerk[t] += weight * (j_val[t] * j_val[t]);
            }
        });
    }

    // Smooth torque and jerk slightly
    const smoothedTorque = movingAverage(torque, smoothing);
    const smoothedJerk = movingAverage(jerk, smoothing);

    // 2. Volume
    const volumes = new Array(n).fill(0);
    for (let t = 0; t < n; t++) {
        volumes[t] = calculateHullVolume(positions[t]);
    }

    // 3. Path Curvature
    // target indices: 13 (LWrist), 16 (RWrist), 3 (RAnkle), 6 (LAnkle)
    const targetIndices = [13, 16, 3, 6];
    const curvature = new Array(n).fill(0);
    const SPEED_THRESH = 0.05;

    const vels = new Array(n).fill(null).map(() => new Array(17).fill([0, 0, 0]));
    const accs = new Array(n).fill(null).map(() => new Array(17).fill([0, 0, 0]));

    for (let t = 1; t < n - 1; t++) {
        for (let j = 0; j < 17; j++) {
            vels[t][j] = vectorMul(vectorSub(positions[t + 1][j], positions[t - 1][j]), 1 / (2 * DT));
        }
    }
    vels[0] = vels[1] || vels[0];
    vels[n - 1] = vels[n - 2] || vels[n - 1];

    for (let t = 1; t < n - 1; t++) {
        for (let j = 0; j < 17; j++) {
            accs[t][j] = vectorMul(vectorSub(vels[t + 1][j], vels[t - 1][j]), 1 / (2 * DT));
        }
    }
    accs[0] = accs[1] || accs[0];
    accs[n - 1] = accs[n - 2] || accs[n - 1];

    for (let t = 1; t < n - 1; t++) {
        let kappaSum = 0;
        let count = 0;
        for (let j of targetIndices) {
            const v = vels[t][j], a = accs[t][j];
            const vNorm = norm(v);
            if (vNorm > SPEED_THRESH) {
                const c = crossProduct(v, a);
                const k = norm(c) / (Math.pow(vNorm, 3));
                kappaSum += Math.min(k, 10.0);
                count++;
            }
        }
        if (count > 0) curvature[t] = kappaSum / count;
    }
    curvature[0] = curvature[1] || 0;
    curvature[n - 1] = curvature[n - 2] || 0;

    // 4 & 5. CoM Height & Postural Sway
    let totalMass = 0;
    for (let w of Object.values(JOINT_MASS_WEIGHTS)) totalMass += w;

    const comTraj = [];
    const comHeight = new Array(n).fill(0);
    const sway = new Array(n).fill(0);

    for (let t = 0; t < n; t++) {
        let com = [0, 0, 0];
        for (let j = 0; j < 17; j++) {
            com = vectorAdd(com, vectorMul(positions[t][j], JOINT_MASS_WEIGHTS[j] / totalMass));
        }
        comTraj.push(com);
        // Human3.6M typically has Z as height (index 2)
        comHeight[t] = com[2];

        // Sway: BoS = average of LAnkle(6) and RAnkle(3)
        const bos = vectorMul(vectorAdd(positions[t][3], positions[t][6]), 0.5);
        // horizontal sway distance (x & y axes: index 0 and 1)
        const dx = com[0] - bos[0];
        const dy = com[1] - bos[1];
        sway[t] = Math.sqrt(dx * dx + dy * dy);
    }

    const smoothedHeight = movingAverage(comHeight, smoothing);
    // Baseline average sway (smoothed by rolling window)
    const smoothedSway = movingAverage(sway, rollingWindow);


    // Compile result
    const ret = [];
    for (let t = 0; t < n; t++) {
        ret.push({
            frameIndex: framesData[t].frameIndex,
            EnergyFlow: energyFlow[t],
            Volume: volumes[t],
            PathCurvature: curvature[t],
            CoMHeight: smoothedHeight[t],
            PosturalSway: smoothedSway[t],
            SwayRaw: sway[t],
            LeftAngularIntensity: omegasL[t],
            RightAngularIntensity: omegasR[t],
            SyncCorrelation: syncPearson[t],
            TransitionTorque: smoothedTorque[t],
            Jerk: smoothedJerk[t]
        });
    }

    return ret;
};
