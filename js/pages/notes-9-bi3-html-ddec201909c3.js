const levelData = {
      'Kingdom': 'The broadest category. All living organisms are divided into 5 kingdoms: Monera, Protista, Fungi, Plantae, Animalia.',
      'Phylum': 'A group of closely related classes. Example: Phylum Chordata includes Pisces, Amphibia, Reptilia, Aves, Mammalia.',
      'Class': 'A group of related orders. Example: Class Mammalia includes orders like Primates, Carnivora, Cetacea.',
      'Order': 'A group of related families. Example: Order Primates includes families like Hominidae (humans), Cercopithecidae (monkeys).',
      'Family': 'A group of related genera. Example: Family Hominidae includes genus Homo and others.',
      'Genus': 'A group of closely related species. Example: Genus Panthera includes lions, tigers, leopards.',
      'Species': 'The most specific level. A group of organisms that can interbreed and produce fertile offspring. Example: Homo sapiens (humans).'
    };
    function showLevel(level) {
      document.getElementById('levelDisplay').innerHTML = '<h4 style="margin-top:0; color:#065f46;">' + level + '</h4><p>' + levelData[level] + '</p>';
    }
  