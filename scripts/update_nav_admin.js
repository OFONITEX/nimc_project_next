const fs = require('fs');

// 1. Sidebar.tsx
let sidebar = fs.readFileSync('components/layout/Sidebar.tsx', 'utf8');
sidebar = sidebar.replace(
  "currentUser?.email === 'brinoekanem@gmail.com' || currentUser?.role === 'admin'",
  "(currentUser?.email || '').toLowerCase().trim() === 'brinoekanem@gmail.com' || currentUser?.role === 'admin'"
);
fs.writeFileSync('components/layout/Sidebar.tsx', sidebar, 'utf8');

// 2. Topbar.tsx
let topbar = fs.readFileSync('components/layout/Topbar.tsx', 'utf8');
topbar = topbar.replace(
  "currentUser.email === 'brinoekanem@gmail.com' || currentUser.role === 'admin'",
  "(currentUser.email || '').toLowerCase().trim() === 'brinoekanem@gmail.com' || currentUser.role === 'admin'"
);
fs.writeFileSync('components/layout/Topbar.tsx', topbar, 'utf8');

console.log('Sidebar and Topbar updated successfully!');

