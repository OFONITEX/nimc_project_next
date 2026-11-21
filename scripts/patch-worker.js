const fs = require('fs');
const path = require('path');

const filePath = path.resolve('C:/Users/REG/Downloads/nimc_project (2)/nimc_project/src/index.js');
let content = fs.readFileSync(filePath, 'utf8');

// Normalize line endings for replacement search
const hasCRLF = content.includes('\r\n');
const lines = content.split(/\r?\n/);

let endpointReplaced = false;
let updateReplaced = false;

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('const statusEndpoints = [') && i + 4 < lines.length) {
    if (lines[i + 1].includes('personalization_status.php')) {
      lines[i + 1] = '          "https://ageverify.com.ng/api/v2/personalization_status.php",';
      lines[i + 2] = '          "https://ageverify.com.ng/api/v1/personalization_status.php",';
      lines[i + 3] = '          "https://ageverify.com.ng/developer/api/ageverify/personalization_status.php"';
      endpointReplaced = true;
      console.log('Line ' + (i + 1) + ': swapped statusEndpoints to V2 priority');
    }
  }

  if (lines[i].includes('await updateVerificationHistoryStatus(cleanTracking, currentStatus, statusMsg, finalDlUrl);')) {
    lines[i] = `        const extraFields = {};
        const innerCitizen = stData.data || {};
        const firstName = stData.firstName || innerCitizen.firstName;
        const middleName = stData.middleName || innerCitizen.middleName;
        const lastName = stData.lastName || innerCitizen.lastName;
        const dob = stData.dateOfBirth || innerCitizen.dateOfBirth;
        const gender = stData.gender || innerCitizen.gender;
        const photo = stData.photo || innerCitizen.photo;
        const ninVal = stData.idNumber || stData.nin || innerCitizen.idNumber || innerCitizen.nin;

        if (firstName) extraFields.first_name = firstName;
        if (middleName) extraFields.middle_name = middleName;
        if (lastName) extraFields.last_name = lastName;
        if (dob) extraFields.date_of_birth = dob;
        if (gender) extraFields.gender = gender;
        if (photo) extraFields.photo_data = photo;
        if (ninVal && !statusMsg.includes(ninVal)) {
          statusMsg = \`\${statusMsg} NIN: \${ninVal}\`.trim();
        }

        await updateVerificationHistoryStatus(cleanTracking, currentStatus, statusMsg, finalDlUrl, extraFields);`;
    updateReplaced = true;
    console.log('Line ' + (i + 1) + ': enhanced updateVerificationHistoryStatus with citizen details');
  }
}

const newline = hasCRLF ? '\r\n' : '\n';
fs.writeFileSync(filePath, lines.join(newline), 'utf8');
console.log('Patch results: endpoints:', endpointReplaced, 'update:', updateReplaced);

