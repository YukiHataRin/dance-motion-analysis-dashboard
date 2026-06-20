import Papa from 'papaparse';
import JSZip from 'jszip';

// Parses a single CSV file containing Human3.6M skeleton data
export const parseSkeletonCSV = (file) => {
    return new Promise((resolve, reject) => {
        Papa.parse(file, {
            header: true,
            dynamicTyping: false,
            skipEmptyLines: true,
            complete: (results) => {
                try {
                    const parsedData = processCSVResults(results.data);
                    resolve({ fileName: file.name, data: parsedData });
                } catch (err) {
                    reject(err);
                }
            },
            error: (err) => {
                reject(err);
            }
        });
    });
};

export const parseSkeletonCSVString = (csvString, fileName) => {
    return new Promise((resolve, reject) => {
        Papa.parse(csvString, {
            header: true,
            dynamicTyping: false,
            skipEmptyLines: true,
            complete: (results) => {
                try {
                    const parsedData = processCSVResults(results.data);
                    resolve({ fileName, data: parsedData });
                } catch (err) {
                    reject(err);
                }
            },
            error: (err) => {
                reject(err);
            }
        });
    });
};

const processCSVResults = (rows) => {
    const frames = [];
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const joints = [];
        // Human3.6M has 17 joints (Joint_0 to Joint_16)
        for (let j = 0; j < 17; j++) {
            const jointStr = row[`Joint_${j}`];
            if (jointStr && typeof jointStr === 'string') {
                const coords = jointStr.split(',').map(s => parseFloat(s.trim()));
                if (coords.length === 3) {
                    joints.push(coords); // [x, y, z]
                } else {
                    joints.push([0, 0, 0]);
                }
            } else {
                joints.push([0, 0, 0]);
            }
        }
        frames.push({
            frameIndex: parseInt(row.Frame || i, 10),
            joints: joints
        });
    }
    return frames;
};

// Parses a ZIP file containing multiple _skeleton.csv files
export const processZipFile = async (file) => {
    const zip = new JSZip();
    const loadedZip = await zip.loadAsync(file);
    const parsedFiles = [];

    const promises = [];
    loadedZip.forEach((relativePath, zipEntry) => {
        if (!zipEntry.dir && relativePath.endsWith('.csv')) {
            const p = zipEntry.async("string").then(csvStr => {
                return parseSkeletonCSVString(csvStr, zipEntry.name);
            });
            promises.push(p);
        }
    });

    const results = await Promise.all(promises);
    results.forEach(res => {
        if (res && res.data.length > 0) {
            parsedFiles.push(res);
        }
    });

    return parsedFiles; // Array of {fileName, data}
};
