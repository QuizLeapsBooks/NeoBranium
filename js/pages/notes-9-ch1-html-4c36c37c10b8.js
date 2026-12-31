const pCanv = document.getElementById('particleCanvas');
    const pCtx = pCanv.getContext('2d');
    let particles = [];

    // Init 100 particles
    for(let i=0; i<100; i++) {
      particles.push({x: Math.random()*200 + 100, y: Math.random()*150 + 100, vx:0, vy:0, origX: (i%10)*15 + 130, origY: Math.floor(i/10)*15 + 130});
    }

    function drawParticles() {
      let t = parseInt(document.getElementById('tempRange').value);
      document.getElementById('tempVal').innerText = t;

      let state = "Solid";
      let color = "#3b82f6";
      let speed = 0.5;
      if(t > 0 && t < 100) { state = "Liquid"; color = "#10b981"; speed = 2; }
      else if(t >= 100) { state = "Gas"; color = "#ef4444"; speed = 5; }

      document.getElementById('stateName').innerText = state;
      document.getElementById('stateName').style.color = color;

      pCtx.clearRect(0,0,400,300);

      particles.forEach(p => {
        if(state === "Solid") {
          // Vibrate around origin
          p.x = p.origX + (Math.random()-0.5)*2;
          p.y = p.origY + (Math.random()-0.5)*2;
        } else {
          // Move freely
          if(Math.random() < 0.05) { p.vx = (Math.random()-0.5)*speed; p.vy = (Math.random()-0.5)*speed; }
          p.x += p.vx; p.y += p.vy;

          // Contain in box if liquid (bottom half), full box if gas
          let maxY = state === "Liquid" ? 300 : 300;
          let minY = state === "Liquid" ? 150 : 0;

          if(p.x < 0 || p.x > 400) p.vx *= -1;
          if(p.y < minY || p.y > maxY) p.vy *= -1;

          // Keep inside bounds
          p.x = Math.max(0, Math.min(400, p.x));
          p.y = Math.max(minY, Math.min(maxY, p.y));
        }

        pCtx.beginPath();
        pCtx.arc(p.x, p.y, 4, 0, Math.PI*2);
        pCtx.fillStyle = color;
        pCtx.fill();
      });
      requestAnimationFrame(drawParticles);
    }
    drawParticles();
  