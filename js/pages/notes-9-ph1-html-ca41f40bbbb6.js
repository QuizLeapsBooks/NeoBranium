const canvas = document.getElementById('vtCanvas');
    const ctx = canvas.getContext('2d');
    const uRange = document.getElementById('uRange');
    const aRange = document.getElementById('aRange');
    const uVal = document.getElementById('uVal');
    const aVal = document.getElementById('aVal');
    
    function draw() {
      ctx.clearRect(0,0,500,300);
      let u = parseInt(uRange.value);
      let a = parseInt(aRange.value);
      uVal.innerText = u; aVal.innerText = a;
      
      // Draw grid
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      for(let i=0; i<500; i+=50) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 300); ctx.stroke(); }
      for(let i=0; i<300; i+=50) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(500, i); ctx.stroke(); }
      
      // Draw axes
      ctx.strokeStyle = "black";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(50, 10); ctx.lineTo(50, 250); ctx.lineTo(490, 250);
      ctx.stroke();
      
      // Draw line
      ctx.beginPath();
      ctx.moveTo(50, 250 - u*2);
      ctx.lineTo(450, 250 - (u + a*10)*2);
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 3;
      ctx.stroke();
      
      // Labels
      ctx.fillStyle = "black";
      ctx.font = "14px Arial";
      ctx.fillText("Time (t) →", 200, 280);
      ctx.save();
      ctx.translate(20, 180);
      ctx.rotate(-Math.PI/2);
      ctx.fillText("Velocity (v)", 0, 0);
      ctx.restore();
    }
    uRange.oninput = draw; aRange.oninput = draw;
    draw();
  