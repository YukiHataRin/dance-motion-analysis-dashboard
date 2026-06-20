# Dance Analysis Frontend - Developer Guide

This project is a high-performance **3D Dance Analysis Dashboard** built with React, Vite, and Three.js. It specializes in analyzing and visualizing human movement metrics from 3D skeleton data (Human3.6M format).

## 🚀 Quick Start

### Build & Run
- **Install Dependencies:** `npm install`
- **Development Server:** `npm run dev` (runs at `http://localhost:5173`)
- **Production Build:** `npm run build`
- **Linting:** `npm run lint`

### Data Input
The application accepts `.csv` files or `.zip` archives containing 3D skeleton coordinates.
- **Format:** Human3.6M (17 joints).
- **Sampling:** Default analysis assumes **30 FPS**.

---

## 🛠️ Technology Stack

- **Core:** React 18 + Vite
- **3D Visualization:** `@react-three/fiber` & `@react-three/drei` (Three.js abstraction)
- **Data Visualization:** `recharts`
- **Styling:** Tailwind CSS + Framer Motion (animations)
- **Math & Geometry:** `quickhull3d` (for volume calculation), `papaparse` (CSV parsing)
- **Icons:** `lucide-react`

---

## 📐 Core Architecture

### 1. Analysis Engine (`src/utils/metrics.js`)
The system calculates 9 core kinetic and geometric metrics:
- **Energy Flow:** Weighted sum of angular velocities squared.
- **Body Geometry (Volume):** Convex hull volume of the 3D skeleton.
- **Path Curvature:** Smoothness/sharpness of limb trajectories.
- **CoM (Center of Mass) Height:** Vertical displacement analysis.
- **Postural Sway:** Stability and deviation from the Base of Support (BoS).
- **L/R Intensity:** Lateral isolation and activity comparison.
- **Sync Correlation:** Pearson correlation between left and right limb movements.
- **Transition Torque:** Rate of change of angular velocity (explosiveness).
- **Jerk:** Rate of change of acceleration (movement smoothness/tremor).

### 2. State Management (`src/App.jsx`)
- Handles multi-file uploads and global coordinate normalization.
- Manages synchronized playback across the 3D viewer and 2D charts.
- Calculates global bounds (`maxBounds`) across all loaded datasets for consistent chart scaling.

### 3. Components
- **`SkeletonViewer`:** Renders the 17-joint skeleton in a responsive 3D stage.
- **`MetricsChart`:** Interactive multi-series line charts with frame synchronization.
- **`ControlPanel`:** Real-time tuning of analysis parameters (Rolling Window, Smoothing).

---

## 🎨 Design System

Follows the **"Analytics Dashboard Elegant"** pattern:
- **Primary Color:** `#1E40AF` (Blue)
- **Accent/CTA:** `#F59E0B` (Amber)
- **Typography:** Fira Code (Headings/Data), Fira Sans (Body)
- **Key Files:** `ui_design.md` contains detailed UI/UX guidelines and accessibility checklists.

---

## 📁 Project Structure

```text
/
├── src/
│   ├── components/       # UI Components (Viewer, Charts, UI)
│   ├── utils/            # Core logic (metrics, dataParser, math)
│   ├── App.jsx           # Main orchestrator
│   └── main.jsx          # Entry point
├── test_files/           # Sample skeleton data for testing
├── analysis_python_scripts.md # Mathematical reference & Python logic
└── ui_design.md          # Design system documentation
```

---

## ⚠️ Development Notes

- **Performance:** Complex metrics like Convex Hull and Jerk are calculated on-the-fly when data is loaded. Use the `params` (smoothing/window) to balance between noise reduction and responsiveness.
- **Coordinate System:** Human3.6M data typically uses **Z as the vertical axis**. The `mathUtils.js` and `metrics.js` expect this convention.
- **Extensibility:** To add a new metric, define the calculation in `metrics.js` and update the `maxBounds` logic in `App.jsx`.
