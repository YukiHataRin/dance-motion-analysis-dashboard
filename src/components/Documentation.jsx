import React from 'react';
import MathJax from 'react-mathjax2';

const metricsInfo = [
    {
        id: 'energy',
        title: '1. 能量與強度 (Energy - Limb Dynamics)',
        def: `E_{\\text{total}}(t) = \\sum_{\\text{limb} \\in \\text{Limbs}} w_{\\text{limb}} \\cdot \\omega_{\\text{limb}}(t)^2`,
        meaning: '算法：肢體角速度能量法\n動作能量強度，具有尺度不變性 (Scale Invariance)，反映舞者的出力程度與動作幅度。',
        variables: [
            { symbol: '\\omega_{\\text{limb}}(t) = \\frac{\\arccos(\\hat{v}_t \\cdot \\hat{v}_{t-1})}{\\Delta t}', desc: '肢體向量角速度。' },
            { symbol: '\\hat{v}_t', desc: '時刻歸一化的肢體向量。' },
            { symbol: 'w_{\\text{limb}}', desc: '該肢體的權重 (通常軀幹 > 四肢)。' }
        ]
    },
    {
        id: 'volume',
        title: '2. 身體空間 (Volume - Space)',
        def: `V(t) = \\text{Volume}(\\text{ConvexHull}(\\{P_1, \\dots, P_{17}\\}_t))`,
        meaning: '算法：凸包體積 (Convex Hull)\n身體在空間中的佔積，反映動作的擴張度 (Extension) 與呼吸感 (Contraction)。',
        variables: [
            { symbol: 'P_i', desc: '第 i 個關節在 3D 空間中的座標。' }
        ]
    },
    {
        id: 'curvature',
        title: '3. 路徑紋理 (Curvature - Texture)',
        def: `\\kappa_{\\text{avg}}(t) = \\frac{1}{N} \\sum_{j \\in \\{Wr, Ank\\}} \\frac{\\|\\vec{v}_j(t) \\times \\vec{a}_j(t)\\|}{\\|\\vec{v}_j(t)\\|^3}`,
        meaning: '算法：離散曲率計算\n動作軌跡的圓滑程度。數值越低越直 (Linear/Pop)，越高越彎曲 (Curvilinear/Ballet)。',
        variables: [
            { symbol: '\\vec{v}_j, \\vec{a}_j', desc: '關節 j 的線速度與線加速度向量。' },
            { symbol: '\\{Wr, Ank\\}', desc: '選定的末端關節點 (例如：手腕、腳踝)。' }
        ]
    },
    {
        id: 'comHeight',
        title: '4. 垂直層次 (Height - Level)',
        def: `H_{\\text{CoM}}(t) = \\frac{\\sum_{i=1}^{17} m_i \\cdot y_i(t)}{\\sum_{i=1}^{17} m_i}`,
        meaning: '算法：加權平均質心高度 (CoM)\n反映動作的垂直層次 (Groundedness)，區分高位、中位與地板動作。',
        variables: [
            { symbol: 'm_i', desc: '身體部位質量權重 (參考 Dempster 模型)。' },
            { symbol: 'y_i(t)', desc: '第 i 個身體部位在時刻 t 的垂直高度。' }
        ]
    },
    {
        id: 'sway',
        title: '5. 動態失衡 (Sway - Balance)',
        def: `\\text{Sway}(t) = \\|P_{\\text{CoM}}^{xz}(t) - P_{\\text{BoS}}^{xz}(t)\\|`,
        meaning: '算法：CoM 與 BoS 投影距離\n姿勢擺盪或水平失衡度，反映動態張力 (Dynamic Tension) 或失衡美學。',
        variables: [
            { symbol: 'P_{\\text{CoM}}^{xz}', desc: '身體質心 (Center of Mass) 在水平面 (XZ 平面) 的投影座標。' },
            { symbol: 'P_{\\text{BoS}}^{xz}', desc: '支撐底座中心 (Base of Support，通常為兩腳踝中點) 的水平投影。' }
        ]
    },
    {
        id: 'intensity',
        title: '6. 左右對比 (Velocity - Comparison)',
        def: `\\Omega_{\\text{Left}}(t) = \\sum_{l \\in L} \\omega_l(t), \\quad \\Omega_{\\text{Right}}(t) = \\sum_{r \\in R} \\omega_r(t)`,
        meaning: '算法：左右半身角速度總和\n比較左右兩側肢體的活躍程度。',
        variables: [
            { symbol: 'L, R', desc: '分別代表左半邊與右半邊的關節集合。' },
            { symbol: '\\omega(t)', desc: '個別關節的角速度。' }
        ]
    },
    {
        id: 'pearson',
        title: '7. 肢體同步 (Sync - Correlation)',
        def: `r_{L,R}(t) = \\frac{\\sum(L_i - \\overline{L})(R_i - \\overline{R})}{\\sqrt{\\sum(L_i - \\overline{L})^2} \\sqrt{\\sum(R_i - \\overline{R})^2}}`,
        meaning: '算法：滾動皮爾森相關係數\n左右半身動作的同步性。+1 代表完全同步 (Unison)，-1 代表反向/對立 (Isolation/Contrast)。',
        variables: [
            { symbol: 'L_i, R_i', desc: '左、右半邊角速度的時間序列資料。' },
            { symbol: '\\overline{L}, \\overline{R}', desc: '時間窗口內的平均角速度。' }
        ]
    },
    {
        id: 'torque',
        title: '8. 轉換力矩 (Transition - Torque)',
        def: `\\tau_{\\text{total}}(t) = \\sum_{\\text{limb}} w_{\\text{limb}} \\cdot |\\alpha_{\\text{limb}}(t)|`,
        meaning: '算法：角加速度 (Angular Acceleration)\n動作轉換的強度或力矩，反映改變動作狀態所需的力。',
        variables: [
            { symbol: '\\alpha_{\\text{limb}}(t) \\approx \\frac{\\omega(t+1) - \\omega(t-1)}{2\\Delta t}', desc: '角加速度，透過相鄰幀的角速度差分近似得出。' }
        ]
    },
    {
        id: 'jerk',
        title: '9. 轉換平滑度 (Transition - Jerk)',
        def: `J_{\\text{cost}}(t) = \\sum_{\\text{limb}} w_{\\text{limb}} \\cdot (\\zeta_{\\text{limb}}(t))^2`,
        meaning: '算法：角急動度 (Angular Jerk)\n動作的平滑度代價。最小急動度 (Minimum Jerk) 是動作熟練度的重要特徵。',
        variables: [
            { symbol: '\\zeta_{\\text{limb}}(t) \\approx \\frac{\\alpha(t+1) - \\alpha(t-1)}{2\\Delta t}', desc: '角急動度，即角加速度對時間的變化率。' }
        ]
    }
];

const Documentation = () => {
    return (
        <div className="bg-surface p-8 rounded-xl border border-border/50 shadow-xl w-full max-w-5xl mx-auto mt-6">
            <h2 className="text-2xl font-bold font-mono text-primary mb-6 border-b border-border/50 pb-4">
                指標與數學定義說明 (Metrics Documentation)
            </h2>

            <MathJax.Context input='tex'>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {metricsInfo.map(info => (
                        <div key={info.id} className="bg-panel/50 p-5 rounded-lg border border-border flex flex-col">
                            <h3 className="text-lg font-semibold text-cta mb-3">{info.title}</h3>
                            <div className="bg-background p-4 rounded text-center text-text mb-4 overflow-x-auto shadow-inner text-sm md:text-base">
                                <MathJax.Node inline>{info.def}</MathJax.Node>
                            </div>
                            <p className="text-text text-sm leading-relaxed whitespace-pre-wrap flex-1">
                                <span className="font-bold text-muted">物理意義：</span>{info.meaning}
                            </p>
                            {info.variables && info.variables.length > 0 && (
                                <div className="mt-4 bg-hover/50 p-3 rounded border border-border">
                                    <h4 className="text-xs font-bold text-muted mb-2 uppercase tracking-wider">變數定義：</h4>
                                    <ul className="space-y-2">
                                        {info.variables.map((v, i) => (
                                            <li key={i} className="text-xs text-text flex items-start gap-2">
                                                <span className="shrink-0 text-cta mt-[-1px]"><MathJax.Node inline>{v.symbol}</MathJax.Node></span>
                                                <span className="leading-snug"> - {v.desc}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </MathJax.Context>
        </div>
    );
};

export default Documentation;
