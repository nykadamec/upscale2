#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const LOGS_DIR = path.join(__dirname, '..', 'logs');

function analyzeEnhancedLogs() {
  console.log('🔍 Analýza Enhanced Logů\n');
  
  const enhancedLogs = fs.readdirSync(LOGS_DIR)
    .filter(file => file.startsWith('upscale_') && file.endsWith('.log'))
    .map(file => {
      const content = fs.readFileSync(path.join(LOGS_DIR, file), 'utf-8');
      return { file, content };
    });

  if (enhancedLogs.length === 0) {
    console.log('❌ Žádné enhanced logy nenalezeny');
    return;
  }

  console.log(`📊 Nalezeno ${enhancedLogs.length} enhanced logů:\n`);

  enhancedLogs.forEach(({ file, content }) => {
    console.log(`📄 ${file}`);
    
    // Extrakce základních informací
    const lines = content.split('\n');
    const sessionInfo = {};
    
    lines.forEach(line => {
      if (line.includes('Input Resolution:')) {
        sessionInfo.inputRes = line.split('Input Resolution: ')[1];
      }
      if (line.includes('Output Resolution:')) {
        sessionInfo.outputRes = line.split('Output Resolution: ')[1];
      }
      if (line.includes('Scale Factor:')) {
        sessionInfo.scale = line.split('Scale Factor: ')[1];
      }
      if (line.includes('Model:')) {
        sessionInfo.model = line.split('Model: ')[1];
      }
      if (line.includes('Total Processing Time:')) {
        sessionInfo.totalTime = line.split('Total Processing Time: ')[1];
      }
      if (line.includes('Total Tiles Processed:')) {
        sessionInfo.totalTiles = line.split('Total Tiles Processed: ')[1];
      }
      if (line.includes('Average Time per Tile:')) {
        sessionInfo.avgTime = line.split('Average Time per Tile: ')[1];
      }
      if (line.includes('Processing Speed:')) {
        sessionInfo.speed = line.split('Processing Speed: ')[1];
      }
    });

    console.log(`   📐 Rozlišení: ${sessionInfo.inputRes} → ${sessionInfo.outputRes}`);
    console.log(`   🔢 Scale: ${sessionInfo.scale}`);
    console.log(`   🤖 Model: ${sessionInfo.model}`);
    console.log(`   ⏱️  Celkový čas: ${sessionInfo.totalTime}`);
    console.log(`   🧩 Tiles: ${sessionInfo.totalTiles}`);
    console.log(`   ⚡ Průměr/tile: ${sessionInfo.avgTime}`);
    console.log(`   🚀 Rychlost: ${sessionInfo.speed}`);
    
    // Kontrola chyb
    const errors = lines.filter(line => line.includes('ERROR')).length;
    const warnings = lines.filter(line => line.includes('WARN')).length;
    
    if (errors > 0) {
      console.log(`   ❌ Chyby: ${errors}`);
    }
    if (warnings > 0) {
      console.log(`   ⚠️  Varování: ${warnings}`);
    }
    
    console.log('');
  });
}

function compareWithJsonLogs() {
  console.log('🔄 Porovnání s JSON logy\n');
  
  const jsonLogs = fs.readdirSync(LOGS_DIR)
    .filter(file => file.match(/^\[.*\] - \d{2}_\d{2}_\d{2}\.log$/))
    .map(file => {
      const content = fs.readFileSync(path.join(LOGS_DIR, file), 'utf-8');
      const lines = content.split('\n').filter(line => line.trim());
      return { file, lines: lines.length };
    });

  const enhancedLogs = fs.readdirSync(LOGS_DIR)
    .filter(file => file.startsWith('upscale_') && file.endsWith('.log'))
    .map(file => {
      const content = fs.readFileSync(path.join(LOGS_DIR, file), 'utf-8');
      const lines = content.split('\n').filter(line => line.trim());
      return { file, lines: lines.length };
    });

  console.log(`📊 JSON logy: ${jsonLogs.length} souborů`);
  console.log(`📊 Enhanced logy: ${enhancedLogs.length} souborů\n`);

  if (jsonLogs.length > 0) {
    const avgJsonLines = jsonLogs.reduce((sum, log) => sum + log.lines, 0) / jsonLogs.length;
    console.log(`📏 Průměrná délka JSON logu: ${Math.round(avgJsonLines)} řádků`);
  }

  if (enhancedLogs.length > 0) {
    const avgEnhancedLines = enhancedLogs.reduce((sum, log) => sum + log.lines, 0) / enhancedLogs.length;
    console.log(`📏 Průměrná délka Enhanced logu: ${Math.round(avgEnhancedLines)} řádků`);
  }
}

function showLogFormats() {
  console.log('📋 Formáty logů\n');
  
  console.log('🔹 JSON Log Format:');
  console.log('   Soubor: [WIDTHxHEIGHT] - HH_MM_SS.log');
  console.log('   Obsah: Kompaktní JSON záznamy');
  console.log('   Účel: Strojové zpracování, debugging\n');
  
  console.log('🔹 Enhanced Log Format:');
  console.log('   Soubor: upscale_WIDTHxHEIGHT_MODEL_YYYY-MM-DD_HH-MM-SS.log');
  console.log('   Obsah: Čitelný formát s progress bary');
  console.log('   Účel: Lidské čtení, analýza výkonu\n');
}

function main() {
  console.log('🚀 Upscale2 Log Analyzer\n');
  
  if (!fs.existsSync(LOGS_DIR)) {
    console.log('❌ Logs adresář neexistuje');
    return;
  }

  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Použití:');
    console.log('  node analyze-logs.js [--enhanced] [--compare] [--formats]');
    console.log('');
    console.log('Možnosti:');
    console.log('  --enhanced    Analyzuj pouze enhanced logy');
    console.log('  --compare     Porovnej JSON a Enhanced logy');
    console.log('  --formats     Zobraz formáty logů');
    console.log('  --help, -h    Zobraz tuto nápovědu');
    return;
  }

  if (args.includes('--formats')) {
    showLogFormats();
  }
  
  if (args.includes('--enhanced') || args.length === 0) {
    analyzeEnhancedLogs();
  }
  
  if (args.includes('--compare')) {
    compareWithJsonLogs();
  }
}

main();
