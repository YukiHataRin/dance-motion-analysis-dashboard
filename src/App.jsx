import React, { useState, useEffect, useRef } from 'react';
import { UploadCloud, Play, Pause, SkipBack, SkipForward, FileText, ArchiveX, Download, Sun, Moon } from 'lucide-react';
import { parseSkeletonCSV, processZipFile } from './utils/dataParser';
import { calculateMetrics } from './utils/metrics';
import { movingAverage } from './utils/mathUtils';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import Papa from 'papaparse';
import SkeletonViewer from './components/SkeletonViewer';
import MetricsChart, { METRIC_CONFIG } from './components/MetricsChart';
import ControlPanel from './components/ControlPanel';
import Documentation from './components/Documentation';

const DEFAULT_METRIC_SMOOTHING = METRIC_CONFIG.reduce((acc, metric) => {
    acc[metric.key] = 1;
    return acc;
}, {});

const applyMetricSmoothing = (metricsArray, smoothingByMetric) => {
    if (!metricsArray.length) return metricsArray;

    const smoothedColumns = {};
    METRIC_CONFIG.forEach(metric => {
        const windowSize = smoothingByMetric[metric.key] || 1;
        const values = metricsArray.map(frame => frame[metric.key]);
        smoothedColumns[metric.key] = movingAverage(values, windowSize);
    });

    return metricsArray.map((frame, frameIdx) => {
        const nextFrame = { ...frame };
        METRIC_CONFIG.forEach(metric => {
            nextFrame[metric.key] = smoothedColumns[metric.key][frameIdx];
        });
        return nextFrame;
    });
};

function App() {
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [activeTab, setActiveTab] = useState('dashboard');
    const [activeMetric, setActiveMetric] = useState(null);
    const [filesData, setFilesData] = useState([]);
    const [selectedFileIdx, setSelectedFileIdx] = useState(0);
    const [currentFrame, setCurrentFrame] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [params, setParams] = useState({ rollingWindow: 30 });
    const [metricSmoothing, setMetricSmoothing] = useState(DEFAULT_METRIC_SMOOTHING);
    const [isLoading, setIsLoading] = useState(false);

    const lastTimeRef = useRef();

    // We now handle metric calculation in useEffect below for bounds calculation
    const currentFile = filesData[selectedFileIdx];

    useEffect(() => {
        const root = window.document.documentElement;
        if (isDarkMode) root.classList.add('dark');
        else root.classList.remove('dark');
    }, [isDarkMode]);

    const handleFileUpload = async (event) => {
        const files = Array.from(event.target.files);
        if (!files.length) return;

        setIsLoading(true);
        let newFilesData = [];

        try {
            for (let file of files) {
                if (file.name.endsWith('.zip')) {
                    const extracted = await processZipFile(file);
                    newFilesData = [...newFilesData, ...extracted];
                } else if (file.name.endsWith('.csv')) {
                    const parsed = await parseSkeletonCSV(file);
                    newFilesData.push(parsed);
                }
            }
            if (newFilesData.length > 0) {
                setFilesData(prev => [...prev, ...newFilesData]);
                if (filesData.length === 0) setSelectedFileIdx(0);
            }
        } catch (err) {
            console.error('Error parsing files:', err);
            alert('無法解析上傳檔案，請確認 CSV 欄位格式是否正確。');
        }
        setIsLoading(false);
    };

    const [allMetrics, setAllMetrics] = useState([]);

    // When filesData or analysis params change, re-calculate base metrics for every file.
    useEffect(() => {
        if (!filesData.length) {
            setAllMetrics([]);
            return;
        }

        const metricsArray = filesData.map(f => calculateMetrics(f.data, { ...params, smoothing: 1 }));
        setAllMetrics(metricsArray);
    }, [filesData, params]);

    const smoothedAllMetrics = React.useMemo(() => {
        return allMetrics.map(metricsArray => applyMetricSmoothing(metricsArray, metricSmoothing));
    }, [allMetrics, metricSmoothing]);

    const handleMetricSmoothingChange = React.useCallback((metricKey, value) => {
        setMetricSmoothing(prev => ({ ...prev, [metricKey]: value }));
    }, []);

    // Active metrics for the viewer
    const metrics = smoothedAllMetrics[selectedFileIdx] || [];

    // Calculate global maximums for each metric
    const maxBounds = React.useMemo(() => {
        const bounds = {
            EnergyFlow: 0, Volume: 0, PathCurvature: 0, CoMHeight: 0,
            PosturalSway: 0, LeftAngularIntensity: 0, RightAngularIntensity: 0,
            SyncCorrelation: 0, TransitionTorque: 0, Jerk: 0
        };

        smoothedAllMetrics.forEach(fileMetrics => {
            fileMetrics.forEach(frame => {
                Object.keys(bounds).forEach(key => {
                    // SyncCorrelation ranges from -1 to 1, others are >= 0. Here we care about the max magnitude for scale.
                    // Or for yAxis domain, we can just track absolute max.
                    if (frame[key] !== undefined && !isNaN(frame[key]) && isFinite(frame[key])) {
                        const val = Math.abs(frame[key]);
                        if (val > bounds[key]) bounds[key] = val;
                    }
                });
            });
        });

        // Ensure some minimum bounds so charts aren't too squished if values are basically 0
        Object.keys(bounds).forEach(key => {
            if (bounds[key] < 0.001) bounds[key] = 1;
            else bounds[key] = bounds[key] * 1.1; // Add 10% padding
        });

        // Sync correlation is always -1 to 1
        bounds.SyncCorrelation = 1;

        return bounds;
    }, [smoothedAllMetrics]);

    const handleExportData = async () => {
        if (!filesData.length || !smoothedAllMetrics.length) return;
        setIsLoading(true);
        try {
            const zip = new JSZip();

            smoothedAllMetrics.forEach((metricsArray, idx) => {
                const originalName = filesData[idx].fileName.replace('.csv', '');
                const csvStr = Papa.unparse(metricsArray);
                zip.file(`SmoothedMetrics_${originalName}.csv`, csvStr);
            });

            const content = await zip.generateAsync({ type: 'blob' });
            saveAs(content, 'DanceAnalysis_SmoothedMetrics.zip');
        } catch (err) {
            console.error('Export error:', err);
            alert('匯出指標失敗。');
        }
        setIsLoading(false);
    };

    const maxFrames = currentFile ? currentFile.data.length - 1 : 0;

    // Playback Loop
    useEffect(() => {
        let reqId;
        const _animate = time => {
            if (lastTimeRef.current != undefined) {
                const dt = time - lastTimeRef.current;
                // Assume 30 FPS target (1000/30 = 33.3ms per frame)
                if (dt > 33.3) {
                    setCurrentFrame(prev => (prev >= maxFrames ? 0 : prev + 1));
                    lastTimeRef.current = time;
                }
            } else {
                lastTimeRef.current = time;
            }
            reqId = requestAnimationFrame(_animate);
        };

        if (isPlaying) {
            reqId = requestAnimationFrame(_animate);
        } else {
            lastTimeRef.current = undefined;
        }

        return () => {
            if (reqId) cancelAnimationFrame(reqId);
        };
    }, [isPlaying, maxFrames]);

    return (
        <div className="min-h-screen p-6 max-w-[1600px] mx-auto flex flex-col gap-6">

            {/* Header */}
            <header className="flex justify-between items-center pb-4 border-b border-border/50">
                <div>
                    <h1 className="text-2xl font-bold font-mono text-primary flex items-center gap-2">
                        <ArchiveX className="w-6 h-6" /> 舞蹈動作分析儀表板
                    </h1>
                    <p className="text-sm text-muted mt-1">3D 骨架、姿態穩定與動作品質指標分析</p>
                </div>
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => setIsDarkMode(!isDarkMode)}
                        className="p-2 rounded-full text-muted hover:text-text hover:bg-hover transition-colors"
                        title={isDarkMode ? "切換至淺色模式" : "切換至深色模式"}
                    >
                        {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                    </button>
                    <a
                        href="https://danceanalysis.hatarinlab.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hidden md:block text-sm font-mono text-secondary hover:text-cta hover:underline underline-offset-4 transition-colors px-2"
                        title="將影片變成骨架與指標檔案"
                    >
                        影片轉換工具 ↗
                    </a>
                    <button
                        onClick={handleExportData}
                        disabled={filesData.length === 0}
                        className="hidden md:flex text-sm font-medium text-cta bg-panel hover:bg-hover disabled:opacity-50 disabled:cursor-not-allowed border border-border transition-colors px-4 py-2 rounded-lg items-center gap-2"
                        title="打包下載所有指標資料"
                    >
                        <Download className="w-4 h-4" />
                        匯出平滑後 CSV
                    </button>
                    <label className="bg-primary hover:bg-secondary transition-colors text-white px-4 py-2 rounded-lg cursor-pointer flex items-center gap-2 shadow-lg shadow-primary/20">
                        <UploadCloud className="w-5 h-5" />
                        <span className="font-medium text-sm">上傳 CSV / ZIP</span>
                        <input type="file" multiple accept=".csv,.zip" className="hidden" onChange={handleFileUpload} />
                    </label>
                </div>
            </header>

            {/* Tabs */}
            <div className="flex gap-4 border-b border-border/50 pb-px">
                <button
                    className={`px-4 py-2 font-mono text-sm transition-colors border-b-2 ${activeTab === 'dashboard' ? 'text-cta border-cta' : 'text-muted border-transparent hover:text-text'}`}
                    onClick={() => setActiveTab('dashboard')}
                >
                    儀表板
                </button>
                <button
                    className={`px-4 py-2 font-mono text-sm transition-colors border-b-2 ${activeTab === 'docs' ? 'text-cta border-cta' : 'text-muted border-transparent hover:text-text'}`}
                    onClick={() => setActiveTab('docs')}
                >
                    指標說明
                </button>
            </div>

            {isLoading && (
                <div className="text-cta animate-pulse font-mono text-center py-4">正在處理檔案，請稍候...</div>
            )}

            {activeTab === 'docs' && <Documentation />}

            {activeTab === 'dashboard' && filesData.length > 0 && (
                <div className="flex flex-col lg:flex-row gap-6 mt-4">

                    <div className="flex flex-col gap-6 w-full lg:w-1/3">
                        <div className="bg-surface p-4 rounded-xl border border-border/50 shadow-md">
                            <h3 className="text-sm font-mono text-text mb-2">選擇資料集</h3>
                            <select
                                className="w-full bg-panel border border-border rounded-lg p-2 text-sm text-text focus:ring-2 focus:ring-primary focus:outline-none"
                                value={selectedFileIdx}
                                onChange={e => {
                                    setIsPlaying(false);
                                    setSelectedFileIdx(Number(e.target.value));
                                    setCurrentFrame(0);
                                }}
                            >
                                {filesData.map((f, idx) => (
                                    <option key={idx} value={idx}>{f.fileName}（{f.data.length} 影格）</option>
                                ))}
                            </select>
                        </div>

                        <SkeletonViewer
                            key={`skeleton-${selectedFileIdx}`}
                            framesData={currentFile?.data || []}
                            currentFrame={currentFrame}
                            activeMetric={activeMetric}
                            currentMetricData={metrics[currentFrame]}
                        />

                        <div className="bg-surface p-4 rounded-xl border border-border/50 shadow-md flex flex-col gap-4">
                            <div className="flex justify-center items-center gap-4">
                                <button onClick={() => setCurrentFrame(0)} className="p-2 hover:bg-hover rounded-full text-text transition-colors">
                                    <SkipBack className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={() => setIsPlaying(!isPlaying)}
                                    className={`p-3 rounded-full shadow-lg ${isPlaying ? 'bg-cta hover:bg-yellow-400 text-background' : 'bg-primary hover:bg-secondary text-white'} transition-colors`}
                                >
                                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1" />}
                                </button>
                                <button onClick={() => setCurrentFrame(maxFrames)} className="p-2 hover:bg-hover rounded-full text-text transition-colors">
                                    <SkipForward className="w-5 h-5" />
                                </button>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="text-xs font-mono text-muted w-12 text-right">{currentFrame}</span>
                                <input
                                    type="range"
                                    min={0}
                                    max={maxFrames}
                                    value={currentFrame}
                                    onChange={e => {
                                        setIsPlaying(false);
                                        setCurrentFrame(Number(e.target.value));
                                    }}
                                    className="flex-1 accent-cta"
                                />
                                <span className="text-xs font-mono text-muted w-12">{maxFrames}</span>
                            </div>
                        </div>

                        <ControlPanel params={params} setParams={setParams} />
                    </div>

                    <div className="flex-1 flex flex-col gap-4">
                        <MetricsChart
                            metrics={metrics}
                            currentFrame={currentFrame}
                            onFrameChange={setCurrentFrame}
                            maxBounds={maxBounds}
                            activeMetric={activeMetric}
                            onMetricSelect={setActiveMetric}
                            metricSmoothing={metricSmoothing}
                            onMetricSmoothingChange={handleMetricSmoothingChange}
                        />
                    </div>

                </div>
            )}

            {activeTab === 'dashboard' && filesData.length === 0 && !isLoading && (
                <div className="flex-1 flex items-center justify-center border-2 border-dashed border-border rounded-2xl bg-panel/50 min-h-[400px] mt-4">
                    <div className="text-center">
                        <FileText className="w-16 h-16 text-muted mx-auto mb-4" />
                        <h2 className="text-xl font-medium text-text mb-2">尚未載入資料</h2>
                        <p className="text-muted text-sm max-w-sm">上傳一個或多個 Human3.6M 格式的 .csv 檔，或上傳包含 CSV 的 .zip 壓縮檔，即可開始分析。</p>
                    </div>
                </div>
            )}

        </div>
    );
}

export default App;
