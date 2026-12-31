function calcMole() {
      let M = parseFloat(document.getElementById('substSelect').value);
      let m = parseFloat(document.getElementById('massRange').value);
      document.getElementById('massVal').innerText = m;

      let moles = (m / M);
      document.getElementById('moleCalc').innerText = moles.toFixed(2);

      let particles = moles * 6.022;
      document.getElementById('partCalc').innerText = particles.toFixed(3) + " × 10²³";
    }
    document.getElementById('substSelect').onchange = calcMole;
    document.getElementById('massRange').oninput = calcMole;
    calcMole();
  