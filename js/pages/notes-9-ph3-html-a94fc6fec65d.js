function updateGravity() {
      let M = parseFloat(document.getElementById('m1Range').value) * Math.pow(10, 24);
      let m = parseFloat(document.getElementById('m2Range').value);
      let d = parseFloat(document.getElementById('dRange').value) * Math.pow(10, 6);
      let G = 6.67e-11;
      
      let F = G * M * m / (d * d);
      
      document.getElementById('m1Val').innerText = (M / 1e24).toFixed(0);
      document.getElementById('m2Val').innerText = m;
      document.getElementById('dVal').innerText = (d / 1e6).toFixed(1);
      document.getElementById('forceResult').innerText = F.toFixed(2);
    }
    
    document.getElementById('m1Range').oninput = updateGravity;
    document.getElementById('m2Range').oninput = updateGravity;
    document.getElementById('dRange').oninput = updateGravity;
    updateGravity();
  