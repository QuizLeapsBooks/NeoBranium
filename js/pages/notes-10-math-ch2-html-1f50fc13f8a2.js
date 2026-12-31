function updateVisualizer() {
            let a = parseFloat(document.getElementById('aRange').value);
            let b = parseFloat(document.getElementById('bRange').value);
            let c = parseFloat(document.getElementById('cRange').value);

            document.getElementById('aVal').innerText = a;
            document.getElementById('bVal').innerText = b;
            document.getElementById('cVal').innerText = c;

            let polyStr = '';
            if (a === 1) polyStr += 'x²';
            else if (a === -1) polyStr += '−x²';
            else if (a !== 0) polyStr += a + 'x²';

            if (b > 0) polyStr += ' + ' + b + 'x';
            else if (b < 0) polyStr += ' − ' + Math.abs(b) + 'x';

            if (c > 0) polyStr += ' + ' + c;
            else if (c < 0) polyStr += ' − ' + Math.abs(c);

            document.getElementById('polyDisplay').innerText = polyStr || '0';

            let D = b*b - 4*a*c;
            document.getElementById('discDisplay').innerText = D.toFixed(1);

            let zeroText = '';
            if (D > 0) zeroText = '2 (Two distinct real zeroes)';
            else if (D === 0) zeroText = '1 (One repeated real zero)';
            else zeroText = '0 (No real zeroes)';
            document.getElementById('zeroCount').innerText = zeroText;
        }

        document.getElementById('aRange').oninput = updateVisualizer;
        document.getElementById('bRange').oninput = updateVisualizer;
        document.getElementById('cRange').oninput = updateVisualizer;
        updateVisualizer();
    