#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const LOGS_DIR = path.join(__dirname, '..', 'logs');

function parseEnhancedLog(content) {
  const lines = content.split('\n');
  const data = {
    startTime: null,
    endTime: null,
    inputRes: null,
    outputRes: null,
    scale: null,
    model: null,
    patchSize: null,
    totalTime: null,
    totalTiles: null,
    avgTimePerTile: null,
    processingSpeed: null,
    errors: 0,
    warnings: 0,
    completed: false
  };

  lines.forEach(line => {
    // Čas začátku
    if (line.includes('UPSCALE SESSION STARTED')) {
      const timeMatch = line.match(/\[(\d{2}:\d{2}:\d{2}\.\d{3})\]/);
      if (timeMatch) data.startTime = timeMatch[1];
    }
    
    // Čas konce
    if (line.includes('SESSION COMPLETED SUCCESSFULLY')) {
      const timeMatch = line.match(/\[(\d{2}:\d{2}:\d{2}\.\d{3})\]/);
      if (timeMatch) data.endTime = timeMatch[1];
      data.completed = true;
    }
    
    // Základní informace
    if (line.includes('Input Resolution:')) {
      data.inputRes = line.split('Input Resolution: ')[1]?.trim();
    }
    if (line.includes('Output Resolution:')) {
      data.outputRes = line.split('Output Resolution: ')[1]?.trim();
    }
    if (line.includes('Scale Factor:')) {
      data.scale = line.split('Scale Factor: ')[1]?.trim();
    }
    if (line.includes('Model:')) {
      data.model = line.split('Model: ')[1]?.trim();
    }
    if (line.includes('Patch Size:')) {
      data.patchSize = line.split('Patch Size: ')[1]?.trim();
    }
    
    // Performance metriky
    if (line.includes('Total Processing Time:')) {
      data.totalTime = line.split('Total Processing Time: ')[1]?.trim();
    }
    if (line.includes('Total Tiles Processed:')) {
      data.totalTiles = parseInt(line.split('Total Tiles Processed: ')[1]?.trim());
    }
    if (line.includes('Average Time per Tile:')) {
      data.avgTimePerTile = line.split('Average Time per Tile: ')[1]?.trim();
    }
    if (line.includes('Processing Speed:')) {
      data.processingSpeed = line.split('Processing Speed: ')[1]?.trim();
    }
    
    // Chyby a varování
    if (line.includes('ERROR')) data.errors++;
    if (line.includes('WARN')) data.warnings++;
  });

  return data;
}

function generatePerformanceReport() {
  console.log('📊 PERFORMANCE REPORT\n');
  console.log('='.repeat(80));
  
  const enhancedLogs = fs.readdirSync(LOGS_DIR)
    .filter(file => file.startsWith('upscale_') && file.endsWith('.log'))
    .map(file => {
      const content = fs.readFileSync(path.join(LOGS_DIR, file), 'utf-8');
      const data = parseEnhancedLog(content);
      return { file, ...data };
    })
    .filter(log => log.completed);

  if (enhancedLogs.length === 0) {
    console.log('❌ Žádné dokončené enhanced logy nenalezeny');
    return;
  }

  console.log(`📈 Analyzováno ${enhancedLogs.length} dokončených sessions\n`);

  // Seskupení podle modelů
  const byModel = {};
  enhancedLogs.forEach(log => {
    if (!byModel[log.model]) byModel[log.model] = [];
    byModel[log.model].push(log);
  });

  Object.keys(byModel).forEach(model => {
    const logs = byModel[model];
    console.log(`🤖 Model: ${model} (${logs.length} sessions)`);
    
    // Průměrné hodnoty
    const avgTiles = logs.reduce((sum, log) => sum + (log.totalTiles || 0), 0) / logs.length;
    const speeds = logs.map(log => {
      const speedStr = log.processingSpeed || '0 pixels/sec';
      return parseInt(speedStr.replace(/[^0-9]/g, '')) || 0;
    });
    const avgSpeed = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
    
    console.log(`   📊 Průměrný počet tiles: ${Math.round(avgTiles)}`);
    console.log(`   🚀 Průměrná rychlost: ${Math.round(avgSpeed).toLocaleString()} pixels/sec`);
    
    // Nejrychlejší a nejpomalejší
    const fastest = Math.max(...speeds);
    const slowest = Math.min(...speeds.filter(s => s > 0));
    
    if (fastest > 0) {
      console.log(`   ⚡ Nejrychlejší: ${fastest.toLocaleString()} pixels/sec`);
    }
    if (slowest > 0 && slowest < fastest) {
      console.log(`   🐌 Nejpomalejší: ${slowest.toLocaleString()} pixels/sec`);
    }
    
    console.log('');
  });

  // Seskupení podle rozlišení
  console.log('📐 Analýza podle rozlišení:\n');
  
  const byResolution = {};
  enhancedLogs.forEach(log => {
    const key = `${log.inputRes} → ${log.outputRes}`;
    if (!byResolution[key]) byResolution[key] = [];
    byResolution[key].push(log);
  });

  Object.keys(byResolution).forEach(resolution => {
    const logs = byResolution[resolution];
    console.log(`📏 ${resolution} (${logs.length} sessions)`);
    
    const times = logs.map(log => {
      const timeStr = log.totalTime || '0s';
      if (timeStr.includes('m')) {
        const parts = timeStr.split('m');
        const minutes = parseInt(parts[0]) || 0;
        const seconds = parseFloat(parts[1].replace('s', '')) || 0;
        return minutes * 60 + seconds;
      }
      return parseFloat(timeStr.replace('s', '')) || 0;
    });
    
    const avgTime = times.reduce((sum, time) => sum + time, 0) / times.length;
    console.log(`   ⏱️  Průměrný čas: ${avgTime.toFixed(1)}s`);
    
    console.log('');
  });

  // Chyby a varování
  const totalErrors = enhancedLogs.reduce((sum, log) => sum + log.errors, 0);
  const totalWarnings = enhancedLogs.reduce((sum, log) => sum + log.warnings, 0);
  
  if (totalErrors > 0 || totalWarnings > 0) {
    console.log('⚠️  Problémy:\n');
    if (totalErrors > 0) {
      console.log(`❌ Celkem chyb: ${totalErrors}`);
    }
    if (totalWarnings > 0) {
      console.log(`⚠️  Celkem varování: ${totalWarnings}`);
    }
    console.log('');
  }

  console.log('='.repeat(80));
}

function generateDetailedReport(filename) {
  const filePath = path.join(LOGS_DIR, filename);
  
  if (!fs.existsSync(filePath)) {
    console.log(`❌ Soubor ${filename} neexistuje`);
    return;
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const data = parseEnhancedLog(content);
  
  console.log(`📄 DETAILNÍ REPORT: ${filename}\n`);
  console.log('='.repeat(80));
  
  console.log('📋 Základní informace:');
  console.log(`   📁 Soubor: ${data.file || 'N/A'}`);
  console.log(`   📐 Vstupní rozlišení: ${data.inputRes || 'N/A'}`);
  console.log(`   📐 Výstupní rozlišení: ${data.outputRes || 'N/A'}`);
  console.log(`   🔢 Scale faktor: ${data.scale || 'N/A'}`);
  console.log(`   🤖 Model: ${data.model || 'N/A'}`);
  console.log(`   🧩 Patch size: ${data.patchSize || 'N/A'}`);
  console.log('');
  
  console.log('⏱️  Časování:');
  console.log(`   🚀 Začátek: ${data.startTime || 'N/A'}`);
  console.log(`   🏁 Konec: ${data.endTime || 'N/A'}`);
  console.log(`   ⏱️  Celkový čas: ${data.totalTime || 'N/A'}`);
  console.log('');
  
  console.log('📊 Performance:');
  console.log(`   🧩 Celkem tiles: ${data.totalTiles || 'N/A'}`);
  console.log(`   ⚡ Průměr/tile: ${data.avgTimePerTile || 'N/A'}`);
  console.log(`   🚀 Rychlost: ${data.processingSpeed || 'N/A'}`);
  console.log('');
  
  if (data.errors > 0 || data.warnings > 0) {
    console.log('⚠️  Problémy:');
    if (data.errors > 0) {
      console.log(`   ❌ Chyby: ${data.errors}`);
    }
    if (data.warnings > 0) {
      console.log(`   ⚠️  Varování: ${data.warnings}`);
    }
    console.log('');
  }
  
  console.log(`✅ Status: ${data.completed ? 'Dokončeno' : 'Nedokončeno'}`);
  console.log('='.repeat(80));
}

function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log('🚀 Upscale2 Report Generator\n');
    console.log('Použití:');
    console.log('  node generate-report.js [--performance] [--detail <filename>]');
    console.log('');
    console.log('Možnosti:');
    console.log('  --performance         Generuj performance report');
    console.log('  --detail <filename>   Detailní report pro konkrétní log');
    console.log('  --help, -h           Zobraz tuto nápovědu');
    return;
  }

  if (!fs.existsSync(LOGS_DIR)) {
    console.log('❌ Logs adresář neexistuje');
    return;
  }

  if (args.includes('--performance')) {
    generatePerformanceReport();
  } else if (args.includes('--detail')) {
    const filenameIndex = args.indexOf('--detail') + 1;
    const filename = args[filenameIndex];
    if (!filename) {
      console.log('❌ Musíte zadat název souboru pro detailní report');
      return;
    }
    generateDetailedReport(filename);
  } else {
    // Default: performance report
    generatePerformanceReport();
  }
}

main();
