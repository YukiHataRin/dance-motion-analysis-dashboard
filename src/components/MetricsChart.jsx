import React, { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import * as Slider from '@radix-ui/react-slider';

export const METRIC_CONFIG = [
    { key: 'EnergyFlow', name: '能量流', color: '#F59E0B', unit: '(rad/s)²' },
    { key: 'Volume', name: '身體空間體積', color: '#3B82F6', unit: 'm³' },
    { key: 'PathCurvature', name: '路徑曲率', color: '#10B981', unit: '1/m' },
    { key: 'CoMHeight', name: '重心高度', color: '#8B5CF6', unit: 'm' },
    { key: 'PosturalSway', name: '姿勢晃動', color: '#EF4444', unit: 'm' },
    { key: 'LeftAngularIntensity', name: '左側角速度強度', color: '#EC4899', unit: 'rad/s' },
    { key: 'RightAngularIntensity', name: '右側角速度強度', color: '#06B6D4', unit: 'rad/s' },
    { key: 'SyncCorrelation', name: '左右同步相關', color: '#F59E0B', unit: 'r' },
    { key: 'TransitionTorque', name: '轉換力矩', color: '#6366F1', unit: 'rad/s²' },
    { key: 'Jerk', name: '急動度', color: '#14B8A6', unit: '(rad/s³)²' }
];

const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <div className="bg-surface border border-border p-2 rounded shadow-xl text-xs font-mono">
                <p className="text-text mb-1">影格：{label}</p>
                {payload.map(p => (
                    <p key={p.dataKey} style={{ color: p.color }}>
                        {p.name}: {p.value.toFixed(3)}
                    </p>
                ))}
            </div>
        );
    }
    return null;
};

const MetricsChart = React.memo(({
    metrics,
    currentFrame,
    onFrameChange,
    maxBounds,
    activeMetric,
    onMetricSelect,
    metricSmoothing,
    onMetricSmoothingChange
}) => {
    const handleClick = (e) => {
        if (e && e.activeLabel !== undefined) {
            onFrameChange(Number(e.activeLabel));
        }
    };

    // Downsample metrics if they are too many (e.g. > 1000) for smoother chart performance
    const chartData = useMemo(() => {
        if (metrics.length <= 1000) return metrics;
        const step = Math.ceil(metrics.length / 1000);
        return metrics.filter((_, idx) => idx % step === 0 || idx === metrics.length - 1);
    }, [metrics]);

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {METRIC_CONFIG.map(config => {
                let domain = ['auto', 'auto'];
                if (maxBounds && maxBounds[config.key]) {
                    if (config.key === 'SyncCorrelation') {
                        domain = [-1, 1];
                    } else if (config.key === 'CoMHeight') {
                        domain = ['auto', maxBounds[config.key]];
                    } else {
                        domain = [0, maxBounds[config.key]];
                    }
                }

                const isActive = activeMetric === config.key;
                const smoothingValue = metricSmoothing?.[config.key] ?? 1;

                return (
                    <div
                        key={config.key}
                        className={`bg-surface p-4 rounded-xl shadow-md transition-colors cursor-pointer border-2 ${isActive ? 'border-cta shadow-cta/20 bg-panel' : 'border-border/50 hover:border-border'}`}
                        onClick={() => onMetricSelect(isActive ? null : config.key)}
                    >
                        <h3 className={`text-sm font-mono mb-3 flex justify-between ${isActive ? 'text-cta' : 'text-text'}`}>
                            <span>{config.name}</span>
                            <span className="text-muted text-xs">{config.unit}</span>
                        </h3>
                        <div className="w-full h-40 cursor-crosshair">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartData} onClick={handleClick}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                                    <XAxis
                                        dataKey="frameIndex"
                                        tick={{ fontSize: 10, fill: 'var(--color-muted)' }}
                                        axisLine={{ stroke: 'var(--color-border)' }}
                                        tickLine={false}
                                        minTickGap={30}
                                        type="number"
                                        domain={[0, metrics.length - 1]}
                                    />
                                    <YAxis
                                        domain={domain}
                                        tick={{ fontSize: 10, fill: 'var(--color-muted)' }}
                                        tickFormatter={(val) => {
                                            if (val === 0) return '0';
                                            if (Math.abs(val) < 0.1) return val.toFixed(3);
                                            return val.toFixed(1);
                                        }}
                                        axisLine={false}
                                        tickLine={false}
                                        width={40}
                                    />
                                    <Tooltip content={<CustomTooltip />} isAnimationActive={false} />
                                    <Line
                                        type="monotone"
                                        dataKey={config.key}
                                        stroke={config.color}
                                        strokeWidth={2}
                                        dot={false}
                                        isAnimationActive={false}
                                        connectNulls
                                    />
                                    <ReferenceLine x={currentFrame} stroke="var(--color-text)" strokeWidth={1} strokeOpacity={0.8} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                        <div
                            className="mt-4 border-t border-border/50 pt-3"
                            onClick={event => event.stopPropagation()}
                        >
                            <div className="flex items-center justify-between gap-3 mb-2">
                                <label className="text-xs font-medium text-text" htmlFor={`smooth-${config.key}`}>
                                    平滑化
                                </label>
                                <span className="text-xs font-mono text-cta bg-panel px-2 py-1 rounded">
                                    {smoothingValue <= 1 ? '原始' : `${smoothingValue} 影格`}
                                </span>
                            </div>
                            <Slider.Root
                                id={`smooth-${config.key}`}
                                className="relative flex items-center select-none touch-none w-full h-5 cursor-pointer"
                                value={[smoothingValue]}
                                min={1}
                                max={90}
                                step={1}
                                aria-label={`${config.name} 平滑化影格數`}
                                onValueChange={([value]) => onMetricSmoothingChange(config.key, value)}
                            >
                                <Slider.Track className="bg-panel relative grow rounded-full h-2 shadow-inner">
                                    <Slider.Range className="absolute bg-cta rounded-full h-full" />
                                </Slider.Track>
                                <Slider.Thumb className="block w-5 h-5 bg-surface rounded-full shadow border-2 border-cta focus:outline-none focus:ring-2 focus:ring-cta/50 transition-transform active:scale-110" />
                            </Slider.Root>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}, (prev, next) => {
    // Custom comparison to avoid re-rendering charts if only currentFrame changes slightly
    // but in practice, currentFrame changes on every frame during playback.
    // The real gain comes from chartData downsampling and isAnimationActive={false}.
    return prev.metrics === next.metrics && 
           prev.currentFrame === next.currentFrame && 
           prev.activeMetric === next.activeMetric &&
           prev.maxBounds === next.maxBounds &&
           prev.metricSmoothing === next.metricSmoothing;
});

export default MetricsChart;
