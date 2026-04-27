import React, { useState, useEffect, useCallback, useRef } from 'react';
import Plot from 'react-plotly.js';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import './App.css';

/**
 * Convert Python-style expression to LaTeX
 */
function exprToLatex(expr) {
  if (!expr || expr.trim() === '') return '';
  
  let latex = expr;
  
  // Handle power operator: x**2 -> x^{2}, (1-x**2) -> (1-x^{2})
  latex = latex.replace(/\*\*(\d+)/g, '^{$1}');
  latex = latex.replace(/\*\*\(([^)]+)\)/g, '^{($1)}');
  
  // Handle multiplication: 2*x -> 2x, x*y -> xy (but keep explicit for clarity)
  latex = latex.replace(/(\d)\*([a-z])/g, '$1$2');
  latex = latex.replace(/([a-z])\*([a-z])/g, '$1 \\cdot $2');
  latex = latex.replace(/\)\*\(/g, ')(');
  latex = latex.replace(/\)\*([a-z])/g, ')$1');
  latex = latex.replace(/([a-z])\*\(/g, '$1(');
  
  // Handle common functions
  latex = latex.replace(/\bsin\b/g, '\\sin');
  latex = latex.replace(/\bcos\b/g, '\\cos');
  latex = latex.replace(/\btan\b/g, '\\tan');
  latex = latex.replace(/\bexp\b/g, '\\exp');
  latex = latex.replace(/\blog\b/g, '\\log');
  latex = latex.replace(/\bsqrt\(/g, '\\sqrt{');
  latex = latex.replace(/\babs\(/g, '|');
  
  // Fix sqrt closing
  let sqrtCount = (latex.match(/\\sqrt\{/g) || []).length;
  for (let i = 0; i < sqrtCount; i++) {
    // Find matching parenthesis and replace with }
    let idx = latex.indexOf('\\sqrt{');
    if (idx !== -1) {
      let depth = 0;
      let started = false;
      for (let j = idx; j < latex.length; j++) {
        if (latex[j] === '{') {
          depth++;
          started = true;
        } else if (latex[j] === ')' && started && depth === 1) {
          latex = latex.substring(0, j) + '}' + latex.substring(j + 1);
          break;
        } else if (latex[j] === '}') {
          depth--;
        }
      }
    }
  }
  
  // Handle constants
  latex = latex.replace(/\bpi\b/g, '\\pi');
  
  // Handle fractions like 0.5 -> keep as is, or 1/2 style
  
  return latex;
}

/**
 * LaTeX-enabled input component
 */
function LatexInput({ value, onChange, placeholder, label }) {
  const [isFocused, setIsFocused] = useState(false);
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef(null);
  const latexRef = useRef(null);
  
  // Sync with parent value
  useEffect(() => {
    setLocalValue(value);
  }, [value]);
  
  // Render LaTeX when not focused
  useEffect(() => {
    if (!isFocused && latexRef.current && localValue) {
      try {
        const latex = exprToLatex(localValue);
        katex.render(latex, latexRef.current, {
          throwOnError: false,
          displayMode: false,
        });
      } catch (e) {
        if (latexRef.current) {
          latexRef.current.textContent = localValue;
        }
      }
    }
  }, [isFocused, localValue]);
  
  const handleFocus = () => {
    setIsFocused(true);
  };
  
  const handleBlur = () => {
    setIsFocused(false);
    onChange(localValue);
  };
  
  const handleChange = (e) => {
    setLocalValue(e.target.value);
  };
  
  const handleLatexClick = () => {
    setIsFocused(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleLatexFocus = () => {
    // When LaTeX preview receives focus (via Tab), switch to input mode
    setIsFocused(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };
  
  return (
    <div className="latex-input-container">
      {isFocused || !localValue ? (
        <input
          ref={inputRef}
          type="text"
          value={localValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className="expr-input"
          placeholder={placeholder}
          spellCheck="false"
          autoFocus={isFocused}
        />
      ) : (
        <div 
          className="latex-preview"
          onClick={handleLatexClick}
          onFocus={handleLatexFocus}
          tabIndex={0}
          title="Click to edit"
        >
          <span ref={latexRef} className="latex-content"></span>
          <span className="edit-hint">✎</span>
        </div>
      )}
    </div>
  );
}

/**
 * Build 2D view with vector field and clicked trajectories
 */
function build2DWithClickedTrajectories(fieldData, trajectories) {
  const { grid, vectors, xlim, ylim, dx_expr, dy_expr } = fieldData;
  const traces = [];
  
  // Add vector field
  const X = grid.x;
  const Y = grid.y;
  const U = vectors.u;
  const V = vectors.v;
  const scale = 0.3;
  
  const xLines = [], yLines = [];
  const xHeads = [], yHeads = [];
  
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < X[i].length; j++) {
      const x0 = X[i][j];
      const y0 = Y[i][j];
      const u = U[i][j];
      const v = V[i][j];
      
      const mag = Math.sqrt(u * u + v * v);
      if (mag > 0) {
        const dxVal = (u / mag) * scale * 0.4;
        const dyVal = (v / mag) * scale * 0.4;
        
        xLines.push(x0, x0 + dxVal, null);
        yLines.push(y0, y0 + dyVal, null);
        
        const angle = Math.atan2(dyVal, dxVal);
        const headSize = 0.08;
        const headX = x0 + dxVal;
        const headY = y0 + dyVal;
        
        xHeads.push(headX - headSize * Math.cos(angle - Math.PI/6), headX, headX - headSize * Math.cos(angle + Math.PI/6), null);
        yHeads.push(headY - headSize * Math.sin(angle - Math.PI/6), headY, headY - headSize * Math.sin(angle + Math.PI/6), null);
      }
    }
  }
  
  traces.push({
    type: 'scatter',
    mode: 'lines',
    x: xLines,
    y: yLines,
    line: { width: 1.5, color: 'rgba(0, 100, 200, 0.6)' },
    hoverinfo: 'x+y',
    name: 'Vector Field',
    showlegend: false
  });
  
  traces.push({
    type: 'scatter',
    mode: 'lines',
    x: xHeads,
    y: yHeads,
    line: { width: 1.5, color: 'rgba(0, 100, 200, 0.6)' },
    hoverinfo: 'skip',
    showlegend: false
  });
  
  // Add clicked trajectories
  if (trajectories && trajectories.length > 0) {
    trajectories.forEach((traj, i) => {
      traces.push({
        type: 'scatter',
        mode: 'lines+markers',
        x: traj.x,
        y: traj.y,
        line: { width: 3, color: traj.color },
        marker: {
          size: traj.x.map((_, idx) => idx === 0 ? 12 : 0),
          color: traj.color,
          symbol: 'circle'
        },
        name: `(${traj.ic[0].toFixed(2)}, ${traj.ic[1].toFixed(2)})`,
        hovertemplate: `<b>Start: (${traj.ic[0].toFixed(2)}, ${traj.ic[1].toFixed(2)})</b><br>` +
                       'x: %{x:.3f}<br>y: %{y:.3f}<extra></extra>',
      });
    });
  }
  
  const layout = {
    title: {
      text: '2D Phase Plane',
      x: 0.5,
      xanchor: 'center',
      font: { size: 20 }
    },
    annotations: [{
      text: `<b>dx/dt</b> = ${dx_expr}<br><b>dy/dt</b> = ${dy_expr}<br><i style="font-size:12px">Click on field to add trajectory</i>`,
      xref: 'paper', yref: 'paper',
      x: 0.5, y: 1.15,
      xanchor: 'center', yanchor: 'middle',
      showarrow: false,
      font: { size: 16, family: 'JetBrains Mono, monospace' },
      bgcolor: 'rgba(255, 255, 255, 0.95)',
      bordercolor: '#334155',
      borderwidth: 2,
      borderpad: 12
    }],
    xaxis: {
      title: 'x',
      range: xlim,
      zeroline: true,
      zerolinecolor: 'lightgray',
      zerolinewidth: 1,
      constrain: 'domain'
    },
    yaxis: {
      title: 'y',
      range: ylim,
      scaleanchor: 'x',
      scaleratio: 1,
      zeroline: true,
      zerolinecolor: 'lightgray',
      zerolinewidth: 1,
      constrain: 'domain'
    },
    width: 800,
    height: 750,
    margin: { t: 170 },
    template: 'plotly_white',
    font: { size: 14 },
    hovermode: 'closest'
  };
  
  return { data: traces, layout };
}

/**
 * Build 2D quiver plot from raw vector field data
 */
function build2DPlotData(data) {
  const { grid, vectors, xlim, ylim, dx_expr, dy_expr } = data;
  const X = grid.x;
  const Y = grid.y;
  const U = vectors.u;
  const V = vectors.v;
  
  // Build quiver arrows manually
  const traces = [];
  const scale = 0.3;
  
  // Flatten grid and compute arrow segments
  const xStart = [], yStart = [], xEnd = [], yEnd = [];
  
  for (let i = 0; i < X.length; i++) {
    for (let j = 0; j < X[i].length; j++) {
      const x0 = X[i][j];
      const y0 = Y[i][j];
      const u = U[i][j];
      const v = V[i][j];
      
      // Normalize and scale
      const mag = Math.sqrt(u * u + v * v);
      if (mag > 0) {
        const dx = (u / mag) * scale * 0.4;
        const dy = (v / mag) * scale * 0.4;
        
        xStart.push(x0);
        yStart.push(y0);
        xEnd.push(x0 + dx);
        yEnd.push(y0 + dy);
      }
    }
  }
  
  // Create line segments for arrows
  const xLines = [];
  const yLines = [];
  for (let i = 0; i < xStart.length; i++) {
    xLines.push(xStart[i], xEnd[i], null);
    yLines.push(yStart[i], yEnd[i], null);
  }
  
  traces.push({
    type: 'scatter',
    mode: 'lines',
    x: xLines,
    y: yLines,
    line: { width: 1.5, color: 'rgba(0, 100, 200, 0.7)' },
    hoverinfo: 'skip',
    name: 'Vector Field'
  });
  
  // Add arrow heads
  const xHeads = [];
  const yHeads = [];
  const arrowSize = 0.08;
  
  for (let i = 0; i < xStart.length; i++) {
    const dx = xEnd[i] - xStart[i];
    const dy = yEnd[i] - yStart[i];
    const angle = Math.atan2(dy, dx);
    
    const headX = xEnd[i];
    const headY = yEnd[i];
    
    // Left barb
    const leftX = headX - arrowSize * Math.cos(angle - Math.PI/6);
    const leftY = headY - arrowSize * Math.sin(angle - Math.PI/6);
    
    // Right barb
    const rightX = headX - arrowSize * Math.cos(angle + Math.PI/6);
    const rightY = headY - arrowSize * Math.sin(angle + Math.PI/6);
    
    xHeads.push(leftX, headX, rightX, null);
    yHeads.push(leftY, headY, rightY, null);
  }
  
  traces.push({
    type: 'scatter',
    mode: 'lines',
    x: xHeads,
    y: yHeads,
    line: { width: 1.5, color: 'rgba(0, 100, 200, 0.7)' },
    hoverinfo: 'skip',
    showlegend: false
  });
  
  const layout = {
    title: {
      text: 'Vector Field for 2D Autonomous ODE',
      x: 0.5,
      xanchor: 'center',
      font: { size: 22 }
    },
    annotations: [{
      text: `<b>dx/dt</b> = ${dx_expr}<br><b>dy/dt</b> = ${dy_expr}`,
      xref: 'paper', yref: 'paper',
      x: 0.5, y: 1.15,
      xanchor: 'center', yanchor: 'middle',
      showarrow: false,
      font: { size: 16, family: 'JetBrains Mono, monospace' },
      bgcolor: 'rgba(255, 255, 255, 0.95)',
      bordercolor: '#334155',
      borderwidth: 2,
      borderpad: 12
    }],
    xaxis: {
      title: 'x',
      range: xlim,
      constrain: 'domain',
      zeroline: true,
      zerolinecolor: 'lightgray',
      zerolinewidth: 1
    },
    yaxis: {
      title: 'y',
      range: ylim,
      scaleanchor: 'x',
      scaleratio: 1,
      constrain: 'domain',
      zeroline: true,
      zerolinecolor: 'lightgray',
      zerolinewidth: 1
    },
    width: 900,
    height: 750,
    margin: { t: 150 },
    template: 'plotly_white',
    font: { size: 14 }
  };
  
  return { data: traces, layout };
}

/**
 * Build 3D trajectory plot from raw trajectory data
 */
function build3DPlotData(data) {
  const { trajectories, dx_expr, dy_expr } = data;
  const traces = [];
  
  // Handle empty trajectories
  if (!trajectories || trajectories.length === 0) {
    return {
      data: [{
        type: 'scatter3d',
        mode: 'markers',
        x: [0], y: [0], z: [0],
        marker: { size: 1, opacity: 0 },
        showlegend: false
      }],
      layout: {
        title: { text: 'No valid trajectories found', x: 0.5 },
        annotations: [{
          text: `<b>dx/dt</b> = ${dx_expr}<br><b>dy/dt</b> = ${dy_expr}<br><br><i>Trajectories diverge too quickly</i>`,
          xref: 'paper', yref: 'paper',
          x: 0.5, y: 0.5,
          showarrow: false,
          font: { size: 16 }
        }],
        scene: {
          xaxis: { title: 'x' },
          yaxis: { title: 'y' },
          zaxis: { title: 't' }
        }
      }
    };
  }
  
  // Calculate ranges first
  let allX = [], allY = [], allT = [];
  trajectories.forEach(traj => {
    allX = allX.concat(traj.x);
    allY = allY.concat(traj.y);
    allT = allT.concat(traj.t);
  });

  const xRange = [Math.min(...allX) - 0.5, Math.max(...allX) + 0.5];
  const yRange = [Math.min(...allY) - 0.5, Math.max(...allY) + 0.5];
  const tRange = [Math.min(...allT), Math.max(...allT)];

  // Add semi-transparent boundary planes with unique colors
  // x = xRange[0] plane (left wall) - light red
  traces.push({
    type: 'surface',
    x: [[xRange[0], xRange[0]], [xRange[0], xRange[0]]],
    y: [[yRange[0], yRange[1]], [yRange[0], yRange[1]]],
    z: [[tRange[0], tRange[0]], [tRange[1], tRange[1]]],
    colorscale: [[0, 'rgba(255, 180, 180, 0.15)'], [1, 'rgba(255, 180, 180, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  // x = xRange[1] plane (right wall) - light blue
  traces.push({
    type: 'surface',
    x: [[xRange[1], xRange[1]], [xRange[1], xRange[1]]],
    y: [[yRange[0], yRange[1]], [yRange[0], yRange[1]]],
    z: [[tRange[0], tRange[0]], [tRange[1], tRange[1]]],
    colorscale: [[0, 'rgba(180, 200, 255, 0.15)'], [1, 'rgba(180, 200, 255, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  // y = yRange[0] plane (front wall) - light green
  traces.push({
    type: 'surface',
    x: [[xRange[0], xRange[1]], [xRange[0], xRange[1]]],
    y: [[yRange[0], yRange[0]], [yRange[0], yRange[0]]],
    z: [[tRange[0], tRange[0]], [tRange[1], tRange[1]]],
    colorscale: [[0, 'rgba(180, 255, 180, 0.15)'], [1, 'rgba(180, 255, 180, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  // y = yRange[1] plane (back wall) - light yellow
  traces.push({
    type: 'surface',
    x: [[xRange[0], xRange[1]], [xRange[0], xRange[1]]],
    y: [[yRange[1], yRange[1]], [yRange[1], yRange[1]]],
    z: [[tRange[0], tRange[0]], [tRange[1], tRange[1]]],
    colorscale: [[0, 'rgba(255, 255, 180, 0.15)'], [1, 'rgba(255, 255, 180, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  // t = tRange[0] plane (bottom) - light purple
  traces.push({
    type: 'surface',
    x: [[xRange[0], xRange[1]], [xRange[0], xRange[1]]],
    y: [[yRange[0], yRange[0]], [yRange[1], yRange[1]]],
    z: [[tRange[0], tRange[0]], [tRange[0], tRange[0]]],
    colorscale: [[0, 'rgba(220, 180, 255, 0.15)'], [1, 'rgba(220, 180, 255, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  // t = tRange[1] plane (top) - light orange
  traces.push({
    type: 'surface',
    x: [[xRange[0], xRange[1]], [xRange[0], xRange[1]]],
    y: [[yRange[0], yRange[0]], [yRange[1], yRange[1]]],
    z: [[tRange[1], tRange[1]], [tRange[1], tRange[1]]],
    colorscale: [[0, 'rgba(255, 220, 180, 0.15)'], [1, 'rgba(255, 220, 180, 0.15)']],
    showscale: false,
    hoverinfo: 'skip',
    showlegend: false
  });

  trajectories.forEach((traj, i) => {
    traces.push({
      type: 'scatter3d',
      mode: 'lines+markers',
      x: traj.x,
      y: traj.y,
      z: traj.t,
      line: { width: 3, color: traj.color },
      marker: {
        size: traj.t.map((_, idx) => idx === 0 ? 8 : 0),
        color: traj.color,
        symbol: 'circle'
      },
      name: `IC: (${traj.ic[0].toFixed(1)}, ${traj.ic[1].toFixed(1)})`,
      hovertemplate: `<b>IC: (${traj.ic[0].toFixed(1)}, ${traj.ic[1].toFixed(1)})</b><br>` +
                     'x: %{x:.3f}<br>y: %{y:.3f}<br>t: %{z:.3f}<extra></extra>',
      legendgroup: `group${i}`,
      showlegend: true
    });
  });

  // Add invisible anchor trace
  traces.push({
    type: 'scatter3d',
    mode: 'markers',
    x: [xRange[0], xRange[1]],
    y: [yRange[0], yRange[1]],
    z: [tRange[0], tRange[1]],
    marker: { size: 0.001, opacity: 0 },
    showlegend: false,
    hoverinfo: 'skip'
  });
  
  const nTraces = traces.length - 1;
  
  const layout = {
    title: {
      text: `3D Trajectories`,
      x: 0.5,
      xanchor: 'center',
      font: { size: 18 }
    },
    annotations: [{
      text: `<b>dx/dt</b> = ${dx_expr}<br><b>dy/dt</b> = ${dy_expr}`,
      xref: 'paper', yref: 'paper',
      x: 0.02, y: 0.98,
      xanchor: 'left', yanchor: 'top',
      showarrow: false,
      font: { size: 14, family: 'JetBrains Mono, monospace' },
      bgcolor: 'rgba(255, 255, 255, 0.95)',
      bordercolor: '#334155',
      borderwidth: 1,
      borderpad: 8
    }],
    scene: {
      xaxis: { title: 'x', range: xRange, autorange: false },
      yaxis: { title: 'y', range: yRange, autorange: false },
      zaxis: { title: 't (time)', range: tRange, autorange: false },
      camera: { eye: { x: 1.5, y: 1.5, z: 1.3 } },
      aspectmode: 'manual',
      aspectratio: { x: 1, y: 1, z: 1.5 }
    },
    width: 1100,
    height: 800,
    template: 'plotly_white',
    font: { size: 12 },
    legend: {
      title: { text: '<b>Initial Conditions</b>', font: { size: 12 } },
      itemclick: 'toggle',
      itemdoubleclick: 'toggleothers',
      itemsizing: 'constant',
      tracegroupgap: 3,
      bgcolor: 'rgba(255, 255, 255, 0.95)',
      bordercolor: '#333',
      borderwidth: 2,
      x: 1.02,
      y: 0.85,
      font: { size: 11 }
    },
    hoverdistance: 20,
    hovermode: 'closest',
    updatemenus: [{
      type: 'buttons',
      direction: 'right',
      active: 0,
      x: 1.02,
      y: 0.95,
      xanchor: 'left',
      yanchor: 'top',
      buttons: [
        {
          label: '☑ all',
          method: 'update',
          args: [{ visible: Array(nTraces).fill(true).concat([true]) }]
        },
        {
          label: '☐ all',
          method: 'update',
          args: [{ visible: Array(nTraces).fill('legendonly').concat([true]) }]
        }
      ],
      bgcolor: 'rgba(255, 255, 255, 0.95)',
      bordercolor: '#333',
      borderwidth: 1,
      font: { size: 12, color: '#000' },
      pad: { l: 5, r: 5, t: 3, b: 3 },
      showactive: true
    }]
  };
  
  return { data: traces, layout };
}

function App() {
  const [dx, setDx] = useState('y');
  const [dy, setDy] = useState('-x');
  const [displayMode, setDisplayMode] = useState('2d'); // '2d' or '3d'
  const [clickedTrajectories, setClickedTrajectories] = useState([]); // Trajectories from clicked points
  const [data2D, setData2D] = useState(null); // Store 2D field data
  const [xlim, setXlim] = useState([-5, 5]);
  const [ylim, setYlim] = useState([-5, 5]);
  const [plotConfig, setPlotConfig] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [examples, setExamples] = useState([]);
  const [showExamples, setShowExamples] = useState(false);
  const [selectedExample, setSelectedExample] = useState(null);
  const [isRotating, setIsRotating] = useState(false);
  const [rotationAngle, setRotationAngle] = useState(0);
  const [isRotatingPlot, setIsRotatingPlot] = useState(false);
  const [plotRotationAngle, setPlotRotationAngle] = useState(0);
  const [userCamera, setUserCamera] = useState(null);
  const [isUserDragging, setIsUserDragging] = useState(false);
  const [angleOffset, setAngleOffset] = useState(0);

  // Fetch examples on mount
  useEffect(() => {
    fetch('/api/examples')
      .then(res => res.json())
      .then(data => setExamples(data))
      .catch(err => console.error('Failed to load examples:', err));
  }, []);

  // Handle camera rotation animation
  useEffect(() => {
    if (!isRotating || !plotConfig || displayMode !== '3d') return;

    const interval = setInterval(() => {
      setRotationAngle(prev => (prev + 2) % 360);
    }, 50);

    return () => clearInterval(interval);
  }, [isRotating, plotConfig, displayMode]);

  // Handle plot rotation animation
  useEffect(() => {
    if (!isRotatingPlot || !plotConfig || displayMode !== '3d') return;

    let animationId;
    let lastTime = Date.now();

    const animate = () => {
      const currentTime = Date.now();
      const deltaTime = currentTime - lastTime;

      if (deltaTime >= 50) {  // Update every 50ms
        setPlotRotationAngle(prev => (prev + 2) % 360);
        lastTime = currentTime;
      }

      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);

    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [isRotatingPlot, plotConfig, displayMode]);

  // Update camera position when rotation angle changes
  useEffect(() => {
    if (!plotConfig || displayMode !== '3d' || !isRotating || isUserDragging) return;

    const radius = 2.5;
    // Apply the user's angle offset to the automatic rotation
    const angleRad = ((rotationAngle + angleOffset) * Math.PI) / 180;

    // If user has manually adjusted camera, preserve radius and z
    let targetEye;
    if (userCamera) {
      // Rotate around the user's custom viewpoint
      const currentRadius = Math.sqrt(userCamera.x * userCamera.x + userCamera.y * userCamera.y);
      targetEye = {
        x: currentRadius * Math.cos(angleRad),
        y: currentRadius * Math.sin(angleRad),
        z: userCamera.z  // Preserve user's z
      };
    } else {
      // Default rotation
      targetEye = {
        x: radius * Math.cos(angleRad),
        y: radius * Math.sin(angleRad),
        z: 1.3
      };
    }

    setPlotConfig(prev => ({
      ...prev,
      layout: {
        ...prev.layout,
        scene: {
          ...prev.layout.scene,
          camera: {
            ...(prev.layout.scene?.camera || {}),
            eye: targetEye
          }
        }
      }
    }));
  }, [rotationAngle, displayMode, isRotating, isUserDragging, userCamera, angleOffset]);

  // Apply rotation transformation to plot data
  const plotDataRef = useRef(null);

  useEffect(() => {
    if (!plotConfig || displayMode !== '3d' || !isRotatingPlot || isUserDragging) return;
    if (!plotConfig.data) return;

    // Skip if data hasn't changed
    if (plotDataRef.current === plotConfig.data && plotConfig.originalData) {
      const angleRad = (plotRotationAngle * Math.PI) / 180;
      const cosTheta = Math.cos(angleRad);
      const sinTheta = Math.sin(angleRad);

      setPlotConfig(prev => {
        const rotatedData = prev.originalData.map((original, idx) => {
          const isSurface = Array.isArray(original.x[0]);

          // Keep surface traces unchanged - return the existing trace object
          if (isSurface) {
            return prev.data[idx];
          }

          // Only rotate trajectory traces
          const rotatedX = original.x.map((x, i) => {
            const y = original.y[i];
            return x * cosTheta - y * sinTheta;
          });
          const rotatedY = original.x.map((x, i) => {
            const y = original.y[i];
            return x * sinTheta + y * cosTheta;
          });

          return {
            ...prev.data[idx],
            x: rotatedX,
            y: rotatedY,
            z: original.z
          };
        });

        return {
          ...prev,
          data: rotatedData
        };
      });
      return;
    }

    plotDataRef.current = plotConfig.data;

    const angleRad = (plotRotationAngle * Math.PI) / 180;
    const cosTheta = Math.cos(angleRad);
    const sinTheta = Math.sin(angleRad);

    setPlotConfig(prev => {
      // Store original data if not already stored
      if (!prev.originalData) {
        prev.originalData = prev.data.map(trace => {
          // Deep copy for both 1D and 2D arrays
          const copyArray = (arr) => {
            if (!arr) return [];
            if (Array.isArray(arr[0])) {
              // 2D array (surface)
              return arr.map(row => [...row]);
            }
            // 1D array (scatter)
            return [...arr];
          };

          return {
            x: copyArray(trace.x),
            y: copyArray(trace.y),
            z: copyArray(trace.z)
          };
        });
      }

      // Apply rotation matrix to each trace
      const rotatedData = prev.originalData.map((original, idx) => {
        // Check if this is a surface (2D arrays) or scatter (1D arrays)
        const isSurface = Array.isArray(original.x[0]);

        // Keep boundary planes fixed - return existing trace object unchanged
        if (isSurface) {
          return prev.data[idx];
        }

        // Rotate 1D arrays for scatter traces (trajectories)
        const rotatedX = original.x.map((x, i) => {
          const y = original.y[i];
          return x * cosTheta - y * sinTheta;
        });
        const rotatedY = original.x.map((x, i) => {
          const y = original.y[i];
          return x * sinTheta + y * cosTheta;
        });

        return {
          ...prev.data[idx],
          x: rotatedX,
          y: rotatedY,
          z: original.z  // t-axis unchanged
        };
      });

      return {
        ...prev,
        data: rotatedData
      };
    });
  }, [plotRotationAngle, displayMode, isRotatingPlot, isUserDragging]);

  const fetchPlot = useCallback(async (overrides = {}) => {
    const mode = overrides.displayMode ?? displayMode;
    const params = {
      dx: overrides.dx ?? dx,
      dy: overrides.dy ?? dy,
      xlim: overrides.xlim ?? xlim,
      ylim: overrides.ylim ?? ylim,
      n: 25
    };

    setLoading(true);
    setError(null);

    try {
      if (mode === '2d') {
        // 2D mode - only fetch field data
        const res = await fetch('/api/plot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, plotType: '2d' }),
        });
        const result = await res.json();
        
        if (!result.success) {
          setError('Failed to compute plot');
          return;
        }
        
        setData2D(result.data);

        // Clear clicked trajectories when expression changes
        let trajectories;
        if (overrides.dx !== undefined || overrides.dy !== undefined) {
          setClickedTrajectories([]);
          trajectories = [];
        } else {
          trajectories = overrides.clickedTrajectories ?? clickedTrajectories;
        }
        const config = build2DWithClickedTrajectories(result.data, trajectories);
        setPlotConfig(config);
      } else {
        // 3D mode - use clicked trajectories if available
        // Clear trajectories when expression changes
        let trajectories;
        if (overrides.dx !== undefined || overrides.dy !== undefined) {
          setClickedTrajectories([]);
          trajectories = [];
        } else {
          trajectories = overrides.clickedTrajectories ?? clickedTrajectories;
        }

        const initialConditions = trajectories.length > 0
          ? trajectories.map(t => t.ic)
          : null;

        const res = await fetch('/api/plot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...params, plotType: '3d', initialConditions }),
        });
        const result = await res.json();
        
        if (!result.success) {
          setError('Failed to compute plot');
          return;
        }
        
        const config = build3DPlotData(result.data);
        // Clear any rotation state when new data is loaded
        config.originalData = null;
        setPlotConfig(config);
      }
    } catch (err) {
      setError('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [dx, dy, displayMode, xlim, ylim, clickedTrajectories]);

  // Auto-fetch on first load
  useEffect(() => {
    fetchPlot();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle display mode change
  const handleDisplayModeChange = (mode) => {
    setDisplayMode(mode);
    setIsRotating(false);
    setIsRotatingPlot(false);
    setRotationAngle(0);
    setPlotRotationAngle(0);
    setUserCamera(null);
    setIsUserDragging(false);
    setAngleOffset(0);
    fetchPlot({ displayMode: mode });
  };

  // Handle user manual camera adjustment during rotation
  const handleRelayout = useCallback((event) => {
    if (displayMode !== '3d') return;

    // Detect when user is dragging
    if (event['scene.camera']) {
      const newCamera = event['scene.camera'];

      if (newCamera.eye && isUserDragging) {
        // Calculate the angle the user moved to
        const userAngle = Math.atan2(newCamera.eye.y, newCamera.eye.x) * 180 / Math.PI;
        const currentAutoAngle = rotationAngle % 360;

        // Calculate the offset between automatic rotation and user's position
        let offset = userAngle - currentAutoAngle;

        // Normalize to [-180, 180]
        if (offset > 180) offset -= 360;
        if (offset < -180) offset += 360;

        setAngleOffset(offset);
        setUserCamera(newCamera.eye);
      }
    }
  }, [displayMode, isUserDragging, rotationAngle]);

  // Handle mouse down on plot - pause rotation
  const handlePlotMouseDown = useCallback(() => {
    if (displayMode === '3d' && (isRotating || isRotatingPlot)) {
      setIsUserDragging(true);
    }
  }, [displayMode, isRotating, isRotatingPlot]);

  // Handle mouse up on plot - resume rotation
  const handlePlotMouseUp = useCallback(() => {
    if (displayMode === '3d') {
      // Resume rotation after a short delay
      setTimeout(() => {
        setIsUserDragging(false);
      }, 100);
    }
  }, [displayMode]);

  // Handle click on 2D plot to add trajectory
  const handlePlotClick = async (event) => {
    if (displayMode !== '2d' || !event.points || event.points.length === 0) return;
    
    const point = event.points[0];
    const x0 = point.x;
    const y0 = point.y;
    
    // Compute trajectory from clicked point
    try {
      const res = await fetch('/api/trajectory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dx, dy, x0, y0 }),
      });
      const result = await res.json();
      
      if (result.success && result.data) {
        const newTrajectories = [...clickedTrajectories, result.data];
        setClickedTrajectories(newTrajectories);
        
        // Rebuild plot with new trajectory
        if (data2D) {
          const config = build2DWithClickedTrajectories(data2D, newTrajectories);
          setPlotConfig(config);
        }
      }
    } catch (err) {
      console.error('Failed to compute trajectory:', err);
    }
  };

  // Clear all trajectories
  const handleClearTrajectories = () => {
    setClickedTrajectories([]);
    if (data2D) {
      const config = build2DWithClickedTrajectories(data2D, []);
      setPlotConfig(config);
    }
  };

  // Auto-fetch when expression changes (on blur)
  const handleDxChange = (newDx) => {
    setDx(newDx);
    fetchPlot({ dx: newDx });
  };

  const handleDyChange = (newDy) => {
    setDy(newDy);
    fetchPlot({ dy: newDy });
  };


  const loadExample = (example) => {
    setDx(example.dx);
    setDy(example.dy);
    setSelectedExample(example);
    setShowExamples(false);
    fetchPlot({ dx: example.dx, dy: example.dy });
  };

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-content">
          <div className="logo">
            <span className="logo-icon">∂</span>
            <h1>ODE Visualizer</h1>
          </div>
          <p className="subtitle">Interactive Phase Plane Analysis</p>
        </div>
      </header>

      <main className="main">
        {/* Control Panel */}
        <aside className="control-panel">
          <form onSubmit={(e) => e.preventDefault()}>
            {/* ODE System Input */}
            <section className="panel-section">
              <h2 className="section-title">
                <span className="section-icon">⎯</span>
                ODE System
              </h2>
              
              <div className="equation-block">
                <div className="equation-row">
                  <span className="derivative">dx/dt</span>
                  <span className="equals">=</span>
                  <LatexInput
                    value={dx}
                    onChange={handleDxChange}
                    placeholder="e.g., y"
                  />
                </div>
                <div className="equation-row">
                  <span className="derivative">dy/dt</span>
                  <span className="equals">=</span>
                  <LatexInput
                    value={dy}
                    onChange={handleDyChange}
                    placeholder="e.g., -x"
                  />
                </div>
              </div>

              {/* Examples dropdown */}
              <div className="examples-container">
                <button
                  type="button"
                  className="examples-toggle"
                  onClick={() => setShowExamples(!showExamples)}
                >
                  <span>{selectedExample ? selectedExample.name : 'Load Example'}</span>
                  <span className={`chevron ${showExamples ? 'open' : ''}`}>▾</span>
                </button>

                {showExamples && (
                  <div className="examples-dropdown">
                    {examples.map((ex, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`example-item ${selectedExample?.name === ex.name ? 'selected' : ''}`}
                        onClick={() => loadExample(ex)}
                      >
                        <span className="example-name">{ex.name}</span>
                        <span className="example-desc">{ex.description}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Display Mode */}
            <section className="panel-section">
              <h2 className="section-title">
                <span className="section-icon">◈</span>
                Display Mode
              </h2>
              
              <div className="display-mode-radios">
                <label className={`mode-radio ${displayMode === '2d' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="displayMode"
                    checked={displayMode === '2d'}
                    onChange={() => handleDisplayModeChange('2d')}
                  />
                  <span className="radio-icon">▦</span>
                  <span>2D Phase Plane</span>
                </label>
                <label className={`mode-radio ${displayMode === '3d' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="displayMode"
                    checked={displayMode === '3d'}
                    onChange={() => handleDisplayModeChange('3d')}
                  />
                  <span className="radio-icon">◇</span>
                  <span>3D Trajectories</span>
                </label>
              </div>
              {displayMode === '3d' && (
                <>
                  <button
                    type="button"
                    className="view-btn"
                    onClick={() => {
                      if (plotConfig && plotConfig.layout.scene) {
                        setPlotConfig({
                          ...plotConfig,
                          layout: {
                            ...plotConfig.layout,
                            scene: {
                              ...plotConfig.layout.scene,
                              camera: { eye: { x: 0, y: 0, z: 2.5 }, up: { x: 0, y: 1, z: 0 } }
                            }
                          }
                        });
                      }
                    }}
                  >
                    <span className="view-icon">⊙</span>
                    Top-down view
                  </button>
                  <button
                    type="button"
                    className="view-btn"
                    onClick={() => {
                      if (plotConfig && plotConfig.layout.scene) {
                        setPlotConfig({
                          ...plotConfig,
                          layout: {
                            ...plotConfig.layout,
                            scene: {
                              ...plotConfig.layout.scene,
                              camera: { eye: { x: 0, y: 2.5, z: 0 }, up: { x: 0, y: 0, z: 1 } }
                            }
                          }
                        });
                      }
                    }}
                  >
                    <span className="view-icon">⊡</span>
                    X-plane view
                  </button>
                  <button
                    type="button"
                    className="view-btn"
                    onClick={() => {
                      if (plotConfig && plotConfig.layout.scene) {
                        setPlotConfig({
                          ...plotConfig,
                          layout: {
                            ...plotConfig.layout,
                            scene: {
                              ...plotConfig.layout.scene,
                              camera: { eye: { x: 2.5, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } }
                            }
                          }
                        });
                      }
                    }}
                  >
                    <span className="view-icon">⊟</span>
                    Y-plane view
                  </button>
                  <button
                    type="button"
                    className={`view-btn ${isRotating ? 'active-rotate' : ''}`}
                    onClick={() => {
                      if (isRotatingPlot) setIsRotatingPlot(false); // Stop plot rotation
                      setIsRotating(!isRotating);
                    }}
                  >
                    <span className="view-icon">{isRotating ? '⏸' : '↻'}</span>
                    {isRotating ? 'Stop Camera' : 'Rotate Camera'}
                  </button>
                  <button
                    type="button"
                    className={`view-btn ${isRotatingPlot ? 'active-rotate' : ''}`}
                    onClick={() => {
                      if (isRotating) setIsRotating(false); // Stop camera rotation
                      setIsRotatingPlot(!isRotatingPlot);
                    }}
                  >
                    <span className="view-icon">{isRotatingPlot ? '⏸' : '⟳'}</span>
                    {isRotatingPlot ? 'Stop Plot' : 'Rotate Plot'}
                  </button>
                </>
              )}
            </section>

            {/* Clear Trajectories (2D mode) */}
            {displayMode === '2d' && clickedTrajectories.length > 0 && (
              <button
                type="button"
                className="clear-btn"
                onClick={handleClearTrajectories}
              >
                Clear trajectories ({clickedTrajectories.length})
              </button>
            )}

            {/* Domain Settings */}
            {displayMode === '2d' && (
              <section className="panel-section">
                <h2 className="section-title">
                  <span className="section-icon">⊞</span>
                  Domain
                </h2>
                
                <div className="domain-inputs">
                  <div className="domain-row">
                    <label>x ∈</label>
                    <input
                      type="number"
                      value={xlim[0]}
                      onChange={(e) => setXlim([parseFloat(e.target.value), xlim[1]])}
                      className="domain-input"
                    />
                    <span className="domain-to">to</span>
                    <input
                      type="number"
                      value={xlim[1]}
                      onChange={(e) => setXlim([xlim[0], parseFloat(e.target.value)])}
                      className="domain-input"
                    />
                  </div>
                  <div className="domain-row">
                    <label>y ∈</label>
                    <input
                      type="number"
                      value={ylim[0]}
                      onChange={(e) => setYlim([parseFloat(e.target.value), ylim[1]])}
                      className="domain-input"
                    />
                    <span className="domain-to">to</span>
                    <input
                      type="number"
                      value={ylim[1]}
                      onChange={(e) => setYlim([ylim[0], parseFloat(e.target.value)])}
                      className="domain-input"
                    />
                  </div>
                  <button
                    type="button"
                    className="domain-update-btn"
                    onClick={() => fetchPlot()}
                  >
                    Update
                  </button>
                </div>
              </section>
            )}

          </form>
          
          {/* Loading indicator */}
          {loading && (
            <div className="loading-indicator">
              <span className="spinner"></span>
              <span>Computing...</span>
            </div>
          )}

          {/* Help Section */}
          <section className="help-section">
            <h3>Expression Syntax</h3>
            <p>Use <code>x</code>, <code>y</code> as variables.</p>
            <p>Supported: <code>sin</code>, <code>cos</code>, <code>exp</code>, <code>log</code>, <code>sqrt</code>, <code>abs</code></p>
            <p>Constants: <code>pi</code>, <code>e</code></p>
            <p className="help-tip">Tip: <code>2x</code> is auto-expanded to <code>2*x</code></p>
          </section>
        </aside>

        {/* Plot Area */}
        <section className="plot-area">
          {error && (
            <div className="error-banner">
              <span className="error-icon">⚠</span>
              <span>{error}</span>
            </div>
          )}
          
          {loading && !plotConfig && (
            <div className="loading-state">
              <div className="loading-spinner"></div>
              <p>Computing vector field...</p>
            </div>
          )}

          {plotConfig && (
            <div
              className="plot-container"
              onMouseDown={handlePlotMouseDown}
              onMouseUp={handlePlotMouseUp}
            >
              <Plot
                data={plotConfig.data}
                layout={{
                  ...plotConfig.layout,
                  autosize: true,
                  paper_bgcolor: 'rgba(0,0,0,0)',
                  plot_bgcolor: 'rgba(255,255,255,0.98)',
                  font: {
                    ...plotConfig.layout.font,
                    family: "'Crimson Pro', Georgia, serif"
                  },
                  dragmode: displayMode === '3d' ? 'orbit' : 'zoom'
                }}
                config={{
                  responsive: true,
                  displayModeBar: true,
                  displaylogo: false,
                  modeBarButtonsToRemove: ['lasso2d', 'select2d'],
                  toImageButtonOptions: {
                    format: 'png',
                    filename: 'ode_plot',
                    scale: 2
                  }
                }}
                style={{ width: '100%', height: '100%' }}
                useResizeHandler={true}
                onClick={handlePlotClick}
                onRelayout={handleRelayout}
              />
            </div>
          )}

          {!plotConfig && !loading && !error && (
            <div className="empty-state">
              <div className="empty-icon">∮</div>
              <h2>Enter an ODE System</h2>
              <p>Configure your differential equations in the panel and click Visualize</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
