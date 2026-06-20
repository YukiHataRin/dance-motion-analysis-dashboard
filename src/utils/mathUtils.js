export const vectorSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vectorAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vectorMul = (a, scalar) => [a[0] * scalar, a[1] * scalar, a[2] * scalar];
export const norm = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1e-6; // prevent zero division
export const normalize = (v) => {
    const n = norm(v);
    return [v[0] / n, v[1] / n, v[2] / n];
};
export const dotProduct = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const crossProduct = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
];
export const clip = (val, min, max) => Math.max(min, Math.min(max, val));
export const angleBetweenUnits = (u1, u2) => {
    let dp = clip(dotProduct(u1, u2), -1.0, 1.0);
    return Math.acos(dp);
};

export const movingAverage = (data, windowSize) => {
    if (data.length === 0) return [];
    if (windowSize <= 1) return data;
    const result = [];
    for (let i = 0; i < data.length; i++) {
        let sum = 0;
        let count = 0;
        for (let j = Math.max(0, i - Math.floor(windowSize / 2)); j <= Math.min(data.length - 1, i + Math.floor(windowSize / 2)); j++) {
            sum += data[j];
            count++;
        }
        result.push(sum / count);
    }
    return result;
};

export const rollingPearson = (series1, series2, windowSize) => {
    const result = [];
    for (let i = 0; i < series1.length; i++) {
        result.push(0);
    }
    for (let i = windowSize - 1; i < series1.length; i++) {
        let sum1 = 0, sum2 = 0;
        for (let j = i - windowSize + 1; j <= i; j++) {
            sum1 += series1[j];
            sum2 += series2[j];
        }
        const mean1 = sum1 / windowSize;
        const mean2 = sum2 / windowSize;

        let num = 0, den1 = 0, den2 = 0;
        for (let j = i - windowSize + 1; j <= i; j++) {
            const d1 = series1[j] - mean1;
            const d2 = series2[j] - mean2;
            num += d1 * d2;
            den1 += d1 * d1;
            den2 += d2 * d2;
        }

        let corr = 0;
        if (den1 > 0 && den2 > 0) {
            corr = num / Math.sqrt(den1 * den2);
        }
        result[i] = isNaN(corr) ? 0 : corr;
    }
    // Fill the beginning with the first computed correlation or 0
    let firstValid = 0;
    for (let i = windowSize - 1; i < result.length; i++) {
        if (!isNaN(result[i])) {
            firstValid = result[i];
            break;
        }
    }
    for (let i = 0; i < windowSize - 1; i++) {
        if (i < result.length) result[i] = firstValid;
    }

    return result;
};
