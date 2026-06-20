import React from 'react';
import * as Slider from '@radix-ui/react-slider';
import { Settings } from 'lucide-react';

const ControlPanel = ({ params, setParams }) => {
    return (
        <div className="bg-surface rounded-xl p-5 border border-border/50 shadow-lg flex flex-col gap-6 w-full max-w-sm">
            <div className="flex items-center gap-2 border-b border-border/50 pb-3">
                <Settings className="w-5 h-5 text-cta" />
                <h3 className="font-mono text-lg font-semibold text-text">分析參數</h3>
            </div>

            {/* Sliding Window */}
            <div className="flex flex-col gap-3">
                <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-text">同步與晃動計算視窗</label>
                    <span className="text-xs font-mono bg-panel px-2 py-1 rounded text-cta">{params.rollingWindow} 影格</span>
                </div>
                <Slider.Root
                    className="relative flex items-center select-none touch-none w-full h-5 cursor-pointer"
                    value={[params.rollingWindow]}
                    max={120}
                    min={5}
                    step={1}
                    onValueChange={([val]) => setParams(p => ({ ...p, rollingWindow: val }))}
                >
                    <Slider.Track className="bg-panel relative grow rounded-full h-2 shadow-inner">
                        <Slider.Range className="absolute bg-primary rounded-full h-full" />
                    </Slider.Track>
                    <Slider.Thumb className="block w-5 h-5 bg-cta rounded-full shadow border-2 border-border focus:outline-none focus:ring-2 focus:ring-cta/50 transition-transform active:scale-110 hover:bg-yellow-400" />
                </Slider.Root>
            </div>

            <div className="text-xs text-muted mt-2 bg-hover/50 p-3 rounded border border-border/50">
                FPS 固定為 30。每張圖表下方可另外設定該指標的平滑化，匯出 CSV 也會套用相同設定。
            </div>
        </div>
    );
};

export default ControlPanel;
