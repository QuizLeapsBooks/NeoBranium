const pCanv = document.getElementById('projCanvas');
    const pCtx = pCanv.getContext('2d');
    
    function drawProj() {
      let v = parseInt(document.getElementById('vRange').value);
      let ang = parseInt(document.getElementById('angRange').value);
      document.getElementById('vVal').innerText = v;
      document.getElementById('angVal').innerText = ang;
      
      pCtx.clearRect(0,0,500,300);
      
      // Draw grid
      pCtx.strokeStyle = "#e2e8f0"; pCtx.lineWidth = 1;
      for(let i=0; i<500; i+=50) { pCtx.beginPath(); pCtx.moveTo(i, 0); pCtx.lineTo(i, 300); pCtx.stroke(); }
      
      // Draw ground
      pCtx.fillStyle = "#22c55e"; pCtx.fillRect(0, 290, 500, 10);
      
      // Draw trajectory
      pCtx.beginPath();
      pCtx.moveTo(10, 290);
      let rad = ang * Math.PI / 180;
      let g = 9.8;
      for(let t=0; t<20; t+=0.1) {
        let x = 10 + (v * Math.cos(rad) * t);
        let y = 290 - (v * Math.sin(rad) * t - 0.5 * g * t * t);
        if (y > 290 && t > 0.1) {
          pCtx.lineTo(x, 290);
          break;
        }
        pCtx.lineTo(x, y);
      }
      pCtx.strokeStyle = '#ef4444'; 
      pCtx.lineWidth = 3;
      pCtx.stroke();
    }
    
    document.getElementById('vRange').oninput = drawProj;
    document.getElementById('angRange').oninput = drawProj;
    drawProj();
  