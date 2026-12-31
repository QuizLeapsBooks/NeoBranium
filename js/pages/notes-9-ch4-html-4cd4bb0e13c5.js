const bCanv = document.getElementById('bohrCanvas');
    const bCtx = bCanv.getContext('2d');
    
    function drawBohr() {
      let Z = parseInt(document.getElementById('elemSelect').value);
      
      bCtx.clearRect(0,0,400,300);
      
      // Draw Nucleus
      bCtx.beginPath();
      bCtx.arc(200, 150, 15, 0, Math.PI*2);
      bCtx.fillStyle = "#ef4444";
      bCtx.fill();
      bCtx.fillStyle = "white";
      bCtx.font = "bold 12px Arial";
      bCtx.textAlign = "center";
      bCtx.fillText("+"+Z, 200, 154);
      
      // Shells configuration
      let shells = [0, 0, 0, 0];
      if(Z <= 2) { shells[0] = Z; }
      else if(Z <= 10) { shells[0] = 2; shells[1] = Z - 2; }
      else if(Z <= 18) { shells[0] = 2; shells[1] = 8; shells[2] = Z - 10; }
      else { shells[0] = 2; shells[1] = 8; shells[2] = 8; shells[3] = Z - 18; }
      
      let radii = [40, 75, 110, 145];
      let time = Date.now() / 1000;
      
      for(let i=0; i<4; i++) {
          if(shells[i] <= 0) continue;
          
          // Draw orbit
          bCtx.beginPath();
          bCtx.arc(200, 150, radii[i], 0, Math.PI*2);
          bCtx.strokeStyle = "#475569";
          bCtx.stroke();
          
          // Draw electrons
          for(let e=0; e<shells[i]; e++) {
              let angle = (e * (Math.PI*2 / shells[i])) + time * (0.8 - i*0.15);
              let ex = 200 + radii[i] * Math.cos(angle);
              let ey = 150 + radii[i] * Math.sin(angle);
              
              bCtx.beginPath();
              bCtx.arc(ex, ey, 5, 0, Math.PI*2);
              bCtx.fillStyle = "#3b82f6";
              bCtx.fill();
          }
      }
      requestAnimationFrame(drawBohr);
    }
    document.getElementById('elemSelect').addEventListener('change', drawBohr);
    drawBohr();
  