const kData = {
        'Monera': 'Unicellular, Prokaryotic (no defined nucleus). Examples: Bacteria, Blue-green algae.',
        'Protista': 'Unicellular, Eukaryotic (defined nucleus). Have cilia/flagella. Examples: Amoeba, Paramecium.',
        'Fungi': 'Multicellular (mostly), Eukaryotic, Heterotrophic (saprophytes). Cell wall made of chitin. Examples: Yeast, Mushroom.',
        'Plantae': 'Multicellular, Eukaryotic, Autotrophic (photosynthesis). Cell wall made of cellulose.',
        'Animalia': 'Multicellular, Eukaryotic, Heterotrophic. No cell wall.'
    };
    function showKingdom(k) {
        document.getElementById('kingdomDisplay').innerHTML = '<h4 style="margin-top:0; color:#1e40af;">' + k + '</h4><p>' + kData[k] + '</p>';
    }
  