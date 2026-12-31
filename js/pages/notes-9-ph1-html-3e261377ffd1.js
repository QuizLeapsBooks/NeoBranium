const circCanvas = document.getElementById('circularCanvas');
    const circCtx = circCanvas.getContext('2d');
    const speedRange = document.getElementById('speedRange');
    const speedVal = document.getElementById('speedVal');
    let angle = 0;
    
    function drawCircular() {
      const speed = parseFloat(speedRange.value);
      speedVal.innerText = speed;
      
      circCtx.clearRect(0, 0, 400, 300);
      
      const cx = 200, cy = 150, radius = 100;
      
      // Draw circle path
      circCtx.beginPath();
      circCtx.arc(cx, cy, radius, 0, 2 * Math.PI);
      circCtx.strokeStyle = "#cbd5e1";
      circCtx.lineWidth = 2;
      circCtx.stroke();
      
      // Draw center
      circCtx.beginPath();
      circCtx.arc(cx, cy, 4, 0, 2 * Math.PI);
      circCtx.fillStyle = "#64748b";
      circCtx.fill();
      
      // Position on circle
      const px = cx + radius * Math.cos(angle);
      const py = cy + radius * Math.sin(angle);
      
      // Draw velocity vector (tangent)
      const vx = -Math.sin(angle) * 30;
      const vy = Math.cos(angle) * 30;
      
      circCtx.beginPath();
      circCtx.moveTo(px, py);
      circCtx.lineTo(px + vx, py + vy);
      circCtx.strokeStyle = "#dc2626";
      circCtx.lineWidth = 3;
      circCtx.stroke();
      
      // Arrow head
      circCtx.beginPath();
      circCtx.arc(px + vx, py + vy, 4, 0, 2 * Math.PI);
      circCtx.fillStyle = "#dc2626";
      circCtx.fill();
      
      // Draw object
      circCtx.beginPath();
      circCtx.arc(px, py, 8, 0, 2 * Math.PI);
      circCtx.fillStyle = "#2563eb";
      circCtx.fill();
      
      // Labels
      circCtx.fillStyle = "#1e293b";
      circCtx.font = "12px Arial";
      circCtx.fillText("v (velocity)", px + vx + 10, py + vy);
      circCtx.fillText("Constant speed, changing direction", 80, 280);
      
      angle += speed * 0.02;
      requestAnimationFrame(drawCircular);
    }
    
    speedRange.oninput = () => {};
    drawCircular();
  