// Ensures expo-modules-core defines WORKLETS_STABLE_API_TARGET when paired with react-native-worklets >= 0.15.0.
const fs = require('fs');
const path = require('path');

const cmakePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'expo-modules-core',
  'android',
  'cmake',
  'worklets.cmake'
);

if (!fs.existsSync(cmakePath)) {
  process.exit(0);
}

const content = fs.readFileSync(cmakePath, 'utf8');
if (content.includes('WORKLETS_STABLE_API_TARGET')) {
  process.exit(0);
}

const anchor = 'use_expo_common(expo-modules-worklets)';
const injection = `${anchor}

target_compile_definitions(
  expo-modules-worklets
  PRIVATE
  "WORKLETS_STABLE_API_TARGET=\\"0.14.0\\""
)`;

if (!content.includes(anchor)) {
  console.warn('fix-worklets-cmake: anchor not found in', cmakePath);
  process.exit(0);
}

fs.writeFileSync(cmakePath, content.replace(anchor, injection), 'utf8');
console.log('fix-worklets-cmake: patched expo-modules-core worklets.cmake');
