// Waveform Visualizer
    const wCtx = document.getElementById('waveCanvas').getContext('2d');
    function drawWave() {
      let f = parseInt(document.getElementById('fqRange').value);
      let a = parseInt(document.getElementById('ampRange').value);
      document.getElementById('fqVal').innerText = f;
      document.getElementById('ampVal').innerText = a;
      
      wCtx.clearRect(0,0,500,200);
      
      // Draw center line
      wCtx.beginPath();
      wCtx.moveTo(0,100);
      wCtx.lineTo(500,100);
      wCtx.strokeStyle = "#cbd5e1";
      wCtx.lineWidth = 1;
      wCtx.stroke();
      
      // Draw wave
      wCtx.beginPath();
      wCtx.moveTo(0,100);
      for(let i=0; i<500; i++) {
        wCtx.lineTo(i, 100 + a * Math.sin(i * f * 0.015));
      }
      wCtx.strokeStyle = '#8b5cf6'; 
      wCtx.lineWidth = 3;
      wCtx.stroke();
    }
    document.getElementById('fqRange').oninput = drawWave;
    document.getElementById('ampRange').oninput = drawWave;
    drawWave();

    // Echo Calculator
    function calculateEcho() {
      const time = parseFloat(document.getElementById('echoTime').value);
      if (isNaN(time) || time <= 0) {
        document.getElementById('echoResult').innerText = 'Please enter a valid time.';
        return;
      }
      const speed = 346; // m/s
      const distance = (speed * time) / 2;
      document.getElementById('echoResult').innerText = 'Distance = ' + distance.toFixed(1) + ' meters';
    }
  