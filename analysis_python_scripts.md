# AI 舞蹈分析指標詳解 (Mathematical & Logical Analysis)

本文件詳細紀錄系統中 9 項核心舞蹈指標的數學定義、物理意義以及程式碼實作邏輯。所有指標均以 **30 FPS** 為採樣頻率（每一幀 1/30 秒紀錄一次）。

---

## 1. 能量流 (Energy Flow)
- **數學定義 (Mathematical Definition)**:
  $$E(t) = \sum_{i \in Limbs} w_i \cdot \omega_i(t)^2$$
  其中 $\omega_i(t)$ 是第 $i$ 個肢體向量在時間 $t$ 的角速度（弧度/秒），$w_i$ 為該肢體的權重。系統預設使用角速度平方和來反映動作的「動能」強度。
- **物理意義 (Physical Meaning)**:
  衡量舞者動作的激烈程度。高能量值代表肢體正在進行快速、大幅度的旋轉（如大跳或快速揮臂）；低能量值則代表動作細微或趨於靜止。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **向量構建**：從 3D 座標提取肢體向量 $\vec{v} = P_{end} - P_{start}$。
  2.  **歸一化**：轉化為單位向量 $\hat{u} = \vec{v} / \|\vec{v}\|$，消除骨架長度差異（具備尺度不變性）。
  3.  **夾角計算**：計算前後幀單位向量的內積，並透過 $\arccos$ 求得夾角 $\theta = \arccos(\hat{u}_t \cdot \hat{u}_{t-1})$（單位為弧度）。
  4.  **速度轉化**：角速度 $\omega = \theta / \Delta t$（其中 $\Delta t = 1/30$ 秒）。
  5.  **加權平方**：將所有肢體的角速度平方後加權累加，得到該幀的總能量值。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_angular_energy(positions, fps):
    n_frames = positions.shape[0]
    dt = 1.0 / fps
    total_energy = np.zeros(n_frames)

    for limb_name, config in LIMB_CONFIG.items():
        weight = config['weight']
        idx_start, idx_end = config['indices']
        
        # 1. 構建肢體向量
        vecs = positions[:, idx_end, :] - positions[:, idx_start, :]
            
        # 2. 歸一化向量
        norms = np.linalg.norm(vecs, axis=1, keepdims=True)
        norms[norms < 1e-6] = 1.0 
        unit_vecs = vecs / norms
        
        # 3. 計算前後幀夾角變化
        dot_products = np.sum(unit_vecs[1:] * unit_vecs[:-1], axis=1)
        dot_products = np.clip(dot_products, -1.0, 1.0)
        angles = np.arccos(dot_products)
        
        # 4. 計算角速度並加權計算能量
        angular_velocity = angles / dt
        limb_energy = np.zeros(n_frames)
        limb_energy[1:] = angular_velocity ** 2
        
        total_energy += weight * limb_energy
        
    return total_energy
```

---

## 2. 身體擴張 (Body Geometry - Volume)
- **數學定義 (Mathematical Definition)**:
  $$V(t) = \text{Volume}(\text{ConvexHull}(\{P_0(t), P_1(t), \dots, P_{16}(t)\}))$$
  其中 $\{P_i(t)\}$ 是第 $t$ 幀中人體 17 個主要關節點的 3D 座標集合。`ConvexHull` 為這些點所構成的最小凸多面體（凸包）。
- **物理意義 (Physical Meaning)**:
  衡量舞者在空間中的「佔據程度」或「呼吸感」。當舞者肢體向外延伸、跳躍或展開時，體積會顯著增加；當舞者縮成一團或肢體貼近軀幹時，體積則會減少。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **點集提取**：提取該幀所有有效的 3D 關節點。
  2.  **過濾無效點**：移除座標全為 0 的點（檢測失敗的噪聲）。
  3.  **凸包計算**：使用 `scipy.spatial.ConvexHull` 計算點集構成的體積 ($m^3$)。計算凸包至少需要 4 個不共面的點。
  4.  **例外處理**：若點數不足或所有點處於同一個平面（體積為 0），則返回 0。

- **Python 程式碼實作 (Python Implementation)**:
```python
from scipy.spatial import ConvexHull, QhullError

def calculate_convex_hull_volume(positions):
    n_frames = positions.shape[0]
    volumes = np.zeros(n_frames)
    
    for t in range(n_frames):
        points = positions[t, :, :] 
        valid_points = points[~np.all(points == 0, axis=1)]
        
        if len(valid_points) >= 4:
            try:
                hull = ConvexHull(valid_points)
                volumes[t] = hull.volume
            except QhullError:
                volumes[t] = 0.0
        else:
            volumes[t] = 0.0
            
    return volumes
```

---

## 3. 路徑曲率 (Path Curvature)
- **數學定義 (Mathematical Definition)**:
  $$\kappa(t) = \frac{\|\vec{v}(t) \times \vec{a}(t)\|}{\|\vec{v}(t)\|^3}$$
  其中 $\vec{v}(t)$ 為末梢關節（手腕、腳踝）的速度向量，$\vec{a}(t)$ 為加速度向量。$\kappa$ 代表該點軌跡的曲率。
- **物理意義 (Physical Meaning)**:
  衡量動作軌跡的「圓潤度」或「銳利度」。曲率越小代表動作越趨於直線或銳角折返；曲率越大則代表動作軌跡越圓滑、曲線感越強。系統通常取左右手腕與左右腳踝的平均曲率。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **數值微分**：計算各關節的速度（一階微分）與加速度（二階微分）。
  2.  **速度閾值過濾**：當速度 $\|\vec{v}\|$ 趨近於 0 時，曲率會趨向無限大（噪聲）。系統設定 `SPEED_THRESHOLD = 0.05` 來過濾靜止狀態。
  3.  **公式計算**：使用向量叉積與範數計算每一幀的曲率。
  4.  **數值限制**：限制最大曲率（如 10.0）以避免異常值影響圖表。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_curvature(positions, fps):
    n_frames = positions.shape[0]
    dt = 1.0 / fps
    SPEED_THRESHOLD = 0.05 
    
    # 1. 計算速度與加速度 (數值微分)
    velocities = np.zeros_like(positions)
    velocities[1:-1] = (positions[2:] - positions[:-2]) / (2 * dt)
    
    accelerations = np.zeros_like(positions)
    accelerations[1:-1] = (velocities[2:] - velocities[:-2]) / (2 * dt)
    
    # 2. 指定末梢關節 (手腕、腳踝)
    target_indices = [13, 16, 6, 3] # H36M 格式
    avg_curvature = np.zeros(n_frames)
    
    for t in range(n_frames):
        kappa_sum = 0
        count = 0
        for j in target_indices:
            v = velocities[t, j]
            a = accelerations[t, j]
            v_norm = np.linalg.norm(v)
            
            # 3. 速度閾值過濾並套用曲率公式
            if v_norm > SPEED_THRESHOLD:
                cross_norm = np.linalg.norm(np.cross(v, a))
                kappa = cross_norm / (v_norm ** 3)
                kappa_sum += min(kappa, 10.0) 
                count += 1
        
        if count > 0:
            avg_curvature[t] = kappa_sum / count
            
    return avg_curvature
```

---

## 4. 重心高度 (CoM Height)
- **數學定義 (Mathematical Definition)**:
  $$H(t) = \frac{\sum_{i=0}^{16} P_{v,i}(t) \cdot m_i}{\sum_{i=0}^{16} m_i}$$
  其中 $P_{v,i}(t)$ 為第 $i$ 個關節在垂直軸的高度座標，$m_i$ 為該部位的生理質量權重（如頭部、軀幹、四肢各有不同比例）。
- **物理意義 (Physical Meaning)**:
  衡量舞者的垂直位移與「重心控制」。它反映了動作中的高低起伏（如跳躍、下沉、蹲下）。穩定且適中的重心高度代表良好的身體控制；劇烈的高度變化則對應著動態的空間層次切換。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **質心計算 (CoM)**：計算所有 17 個關節點座標的加權平均值，得到每一幀的身體總質心 (Center of Mass)。
  2.  **高度提取**：從 3D 質心座標中提取垂直軸數值（系統預設 $Y$ 軸索引為 1 或 $Z$ 軸索引為 2）。
  3.  **平滑處理**：由於重心位置對數據噪聲較敏感，通常會套用 5 幀的移動平均平滑。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_center_of_mass(positions, mass_weights):
    # mass_weights 為字典，定義各關節點的質量比例
    n_frames = positions.shape[0]
    com_trajectory = np.zeros((n_frames, 3))
    total_mass = sum(mass_weights.values())
    
    for t in range(n_frames):
        weighted_sum = np.zeros(3)
        for joint_idx, weight in mass_weights.items():
            pos = positions[t, joint_idx]
            weighted_sum += pos * weight
        com_trajectory[t] = weighted_sum / total_mass
            
    return com_trajectory # 重心高度即為 com_trajectory[:, vertical_axis]
```

---

## 5. 重心晃動 (Postural Sway)
- **數學定義 (Mathematical Definition)**:
  $$S(t) = \|\text{CoM}_{h}(t) - \text{BoS}_{h}(t)\|$$
  其中 $\text{CoM}_{h}(t)$ 為身體質心在水平面上的投影座標，$\text{BoS}_{h}(t)$ 為支撐中心（Base of Support）在水平面上的投影點（系統以兩腳踝中點近似）。$\|\cdot\|$ 為歐幾里得距離。
- **物理意義 (Physical Meaning)**:
  衡量舞者動作的「不穩定性」或「偏移感」。反映了重心相對於支撐點的偏差。數值越大代表舞者重心偏離平衡點越遠，通常出現在大幅度傾斜、失去平衡或非對稱性發力的瞬間。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **支撐中心計算**：提取左右腳踝（H36M 索引 3, 6）的座標，計算其幾何中點作為支撐中心。
  2.  **投影距離**：計算質心與支撐中心在水平軸（如 $X$ 與 $Z$）上的 2D 歐幾里得距離。
  3.  **平滑處理**：通常套用 5 幀的移動平均平滑以消除關節檢測的小幅跳動。

- **Python 程式碼實作 (Python Implementation)**:
```python
def analyze_stability(positions, com_trajectory, horiz_indices=[0, 2], feet_indices=[3, 6]):
    n_frames = positions.shape[0]
    sway_distance = np.zeros(n_frames)
    
    for t in range(n_frames):
        # 1. 計算支撐中心 (兩腳踝中點)
        right_ankle = positions[t, feet_indices[0]]
        left_ankle = positions[t, feet_indices[1]]
        bos_center = (left_ankle + right_ankle) / 2.0
        
        # 2. 計算重心與支撐中心在水平面的距離
        com = com_trajectory[t]
        diff_horiz = com[horiz_indices] - bos_center[horiz_indices]
        sway_distance[t] = np.linalg.norm(diff_horiz)
        
    return sway_distance
```

---

## 6. 左右肢體強度 (L/R Angular Intensity)
- **數學定義 (Mathematical Definition)**:
  $$I_{L}(t) = \sum_{i \in \text{Left Limbs}} \omega_i(t), \quad I_{R}(t) = \sum_{i \in \text{Right Limbs}} \omega_i(t)$$
  其中 $\omega_i(t)$ 為第 $i$ 個肢體向量的標量角速度（弧度/秒）。
- **物理意義 (Physical Meaning)**:
  對比身體左側與右側的動作活躍度。這對於分析「肢體隔離 (Isolation)」或「側重習慣」非常有用。例如，當舞者只揮動左臂時，$I_L$ 會遠大於 $I_R$；當進行對稱性動作時，兩者數值應接近。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **分組定義**：將骨架分為左側組（左手臂、左腿）與右側組（右手臂、右腿）。
  2.  **角速度計算**：沿用能量流的邏輯，計算每個肢體向量的方向變化率。
  3.  **分組累加**：在每一幀中，分別將左側與右側肢體的角速度標量加總。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_lr_intensity(positions, fps):
    n_frames = positions.shape[0]
    dt = 1.0 / fps
    ang_vel_left = np.zeros(n_frames)
    ang_vel_right = np.zeros(n_frames)
    
    for limb_group, segments in LIMBS.items():
        for (idx_start, idx_end) in segments:
            # 計算該肢體角速度 omega
            vecs = positions[:, idx_end, :] - positions[:, idx_start, :]
            unit_vecs = vecs / np.linalg.norm(vecs, axis=1, keepdims=True)
            dot_products = np.sum(unit_vecs[1:] * unit_vecs[:-1], axis=1)
            angles = np.arccos(np.clip(dot_products, -1.0, 1.0))
            omega = np.zeros(n_frames)
            omega[1:] = angles / dt
            
            if 'Left' in limb_group:
                ang_vel_left += omega
            elif 'Right' in limb_group:
                ang_vel_right += omega
                
    return ang_vel_left, ang_vel_right
```

---

## 7. 同步相關係數 (Pearson Correlation)
- **數學定義 (Mathematical Definition)**:
  $$\rho(t) = \frac{\text{cov}(I_L, I_R)}{\sigma_{I_L} \sigma_{I_R}}$$
  這是左側強度 $I_L$ 與右側強度 $I_R$ 在 **1 秒 (30 幀)** 滾動窗口內的 Pearson 相關係數。
- **物理意義 (Physical Meaning)**:
  衡量左右身體的協調性與同步率。
  - **$\rho \approx 1$**：高度同步，如對稱的擴胸。
  - **$\rho \approx -1$**：高度非同步（反向），如跑步時的手臂交替。
  - **$\rho \approx 0$**：左右動作獨立，常見於複雜的 Isolation。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **滾動窗口**：設定 30 幀的窗口。
  2.  **相關計算**：利用 Pandas 的 `rolling().corr()` 計算序列間的皮爾森相關係數。
  3.  **填充空值**：初期窗口不足時以 0 填充。

- **Python 程式碼實作 (Python Implementation)**:
```python
import pandas as pd

def calculate_sync_correlation(series_l, series_r, window_size=30):
    s1_pd = pd.Series(series_l)
    s2_pd = pd.Series(series_r)
    rolling_corr = s1_pd.rolling(window=window_size).corr(s2_pd).fillna(0)
    return rolling_corr.values
```

---

## 8. 過渡扭矩 (Transition Torque)
- **數學定義 (Mathematical Definition)**:
  $$\tau(t) = \sum_{i \in Limbs} w_i \cdot \left| \frac{d\omega_i(t)}{dt} \right|$$
  其中 $\omega_i(t)$ 為肢體角速度，$\tau$ 是角加速度的加權絕對值總和。
- **物理意義 (Physical Meaning)**:
  衡量動作切換時產生的「爆發力」或「過渡強度」。它反映了改變運動狀態所需的努力程度。扭矩峰值通常出現在動作突然啟動、停止或劇烈轉向的瞬間（如發力點）。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **數值微分**：計算角速度的一階導數。
  2.  **加權累加**：取絕對值並乘以肢體權重（核心軀幹權重較高）。
  3.  **平滑處理**：微分運算後通常進行 5 幀以上的移動平均平滑。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_torque(omega_series, fps, weights):
    n_frames = len(next(iter(omega_series.values())))
    dt = 1.0 / fps
    total_torque = np.zeros(n_frames)
    
    for limb_name, omega in omega_series.items():
        weight = weights.get(limb_name, 0.1)
        # 1. 計算角加速度 (Alpha)
        alpha = np.zeros(n_frames)
        alpha[1:-1] = (omega[2:] - omega[:-2]) / (2 * dt)
        
        # 2. 加權絕對值累加
        total_torque += weight * np.abs(alpha)
        
    return total_torque
```

---

## 9. 急動度 (Jerk)
- **數學定義 (Mathematical Definition)**:
  $$J(t) = \sum_{i \in Limbs} w_i \cdot \left( \frac{d\alpha_i(t)}{dt} \right)^2$$
  其中 $\alpha_i(t)$ 是角加速度，$J$ 是角加速度的一階導數（即位置對時間的三階導數）的平方加權總和。
- **物理意義 (Physical Meaning)**:
  衡量動作的「流暢度」或「卡頓感」。低 Jerk 值代表動作極其平滑（如現代舞的流動）；高 Jerk 值則代表動作中存在不穩定的抖動、碎拍或突兀的停頓。
- **程式碼實作邏輯 (Code Logic)**:
  1.  **數據平滑**：三階微分會放大噪聲，計算前必須先對位置進行平滑。
  2.  **連續微分**：計算 $\omega \rightarrow \alpha \rightarrow j$ (Jerk)。
  3.  **能量化處理**：取 Jerk 的平方以反映維持動作平滑所需的代價。
  4.  **顯示平滑**：對計算結果進行最後一次移動平均。

- **Python 程式碼實作 (Python Implementation)**:
```python
def calculate_jerk(omega_series, fps, weights):
    n_frames = len(next(iter(omega_series.values())))
    dt = 1.0 / fps
    total_jerk = np.zeros(n_frames)
    
    for limb_name, omega in omega_series.items():
        weight = weights.get(limb_name, 0.1)
        # 1. 計算角加速度 alpha
        alpha = np.zeros(n_frames)
        alpha[1:-1] = (omega[2:] - omega[:-2]) / (2 * dt)
        
        # 2. 計算角急動度 jerk (d_alpha/dt)
        j = np.zeros(n_frames)
        j[1:-1] = (alpha[2:] - alpha[:-2]) / (2 * dt)
        
        # 3. 加權平方累加
        total_jerk += weight * (j ** 2)
        
    return total_jerk
```
