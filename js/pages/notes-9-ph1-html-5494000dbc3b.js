function solveMotion() {
      const eq = document.getElementById('eqSelect').value;
      const u = document.getElementById('calcU').value !== '' ? parseFloat(document.getElementById('calcU').value) : null;
      const v = document.getElementById('calcV').value !== '' ? parseFloat(document.getElementById('calcV').value) : null;
      const a = document.getElementById('calcA').value !== '' ? parseFloat(document.getElementById('calcA').value) : null;
      const t = document.getElementById('calcT').value !== '' ? parseFloat(document.getElementById('calcT').value) : null;
      const s = document.getElementById('calcS').value !== '' ? parseFloat(document.getElementById('calcS').value) : null;
      const resultDiv = document.getElementById('calcResult');
      
      let result = '';
      
      try {
        if (eq === 'vuat') {
          if (u !== null && a !== null && t !== null && v === null) {
            result = `v = ${u} + ${a} × ${t} = <strong>${(u + a * t).toFixed(2)} m/s</strong>`;
          } else if (v !== null && a !== null && t !== null && u === null) {
            result = `u = ${v} − ${a} × ${t} = <strong>${(v - a * t).toFixed(2)} m/s</strong>`;
          } else if (v !== null && u !== null && t !== null && a === null) {
            result = `a = (${v} − ${u}) / ${t} = <strong>${((v - u) / t).toFixed(2)} m/s²</strong>`;
          } else if (v !== null && u !== null && a !== null && t === null) {
            result = `t = (${v} − ${u}) / ${a} = <strong>${((v - u) / a).toFixed(2)} s</strong>`;
          } else {
            result = 'Please fill exactly 3 values and leave the unknown empty.';
          }
        } else if (eq === 'sut') {
          if (u !== null && a !== null && t !== null && s === null) {
            const val = u * t + 0.5 * a * t * t;
            result = `s = ${u}×${t} + ½×${a}×${t}² = <strong>${val.toFixed(2)} m</strong>`;
          } else {
            result = 'For s = ut + ½at², provide u, a, and t. Leave s empty.';
          }
        } else if (eq === 'vuas') {
          if (u !== null && v !== null && a !== null && s === null) {
            result = `s = (${v}² − ${u}²) / (2×${a}) = <strong>${((v*v - u*u) / (2*a)).toFixed(2)} m</strong>`;
          } else if (u !== null && a !== null && s !== null && v === null) {
            const vv = Math.sqrt(u*u + 2*a*s);
            result = `v = √(${u}² + 2×${a}×${s}) = <strong>${vv.toFixed(2)} m/s</strong>`;
          } else {
            result = 'For v² = u² + 2as, provide any 3 of u, v, a, s.';
          }
        }
      } catch(e) {
        result = 'Error in calculation. Check your inputs.';
      }
      
      resultDiv.innerHTML = result;
    }
  