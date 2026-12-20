import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageInfo = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
const outIndex = process.argv.indexOf('--out');
const outDir = resolve(outIndex >= 0 ? process.argv[outIndex + 1] : '.smithery-bundle');

if (outIndex >= 0 && !process.argv[outIndex + 1]) {
  throw new Error('--out requires a directory');
}

const manifest = {
  manifest_version: '0.2',
  name: 'mcp-scope',
  display_name: 'mcp-scope',
  version: packageInfo.version,
  description: packageInfo.description,
  author: {
    name: 'Hamza Qasim (TopiTAP)',
    url: 'https://github.com/TopiTAP',
  },
  homepage: 'https://github.com/TopiTAP/mcp-scope',
  server: {
    type: 'node',
    entry_point: 'node_modules/@ha282504/mcp-scope/dist/cli.js',
    mcp_config: {
      command: 'node',
      args: ['${__dirname}/node_modules/@ha282504/mcp-scope/dist/cli.js', 'mcp'],
    },
  },
};
const bundlePackage = {
  private: true,
  dependencies: { '@ha282504/mcp-scope': packageInfo.version },
};

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
await writeFile(join(outDir, 'package.json'), `${JSON.stringify(bundlePackage, null, 2)}\n`);

console.log(`Bundle files written to ${outDir}`);
console.log('Next steps: run npm install in the bundle directory, then npx @anthropic-ai/mcpb validate and npx @anthropic-ai/mcpb pack. Run smithery login, then publish via the Smithery web flow.');
