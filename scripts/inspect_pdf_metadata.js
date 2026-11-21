const fs = require('fs');

function inspectPdf(filePath) {
  const buf = fs.readFileSync(filePath);
  const str = buf.toString('latin1', 0, Math.min(buf.length, 5000));
  const trailerStr = buf.toString('latin1', Math.max(0, buf.length - 5000));
  
  console.log('=== ' + filePath + ' ===');
  console.log('Size:', buf.length);
  
  // Producer / Creator
  const creatorMatch = (str + trailerStr).match(/\/(Creator|Producer|Author|Title)\s*\(([^)]+)\)/g);
  console.log('Metadata:', creatorMatch);
  
  // Check if jsPDF was used
  if ((str + trailerStr).includes('jsPDF')) {
    console.log('Contains: jsPDF');
  }
  // Check html2pdf or other markers
  const matchAcro = (str + trailerStr).match(/jsPDF [^\r\n\/]+/g);
  if (matchAcro) console.log('jsPDF version:', matchAcro);
}

inspectPdf('C:\\Users\\REG\\Downloads\\EKANEM OFONMBUK JAMES Premium Slip.pdf');
inspectPdf('C:\\Users\\REG\\Downloads\\EKANEM OFONMBUK JAMES Standard Slip.pdf');
inspectPdf('C:\\Users\\REG\\Downloads\\EKANEM OFONMBUK JAMES Regular Slip.pdf');

