export const SANDBOX_ORIGIN = 'https://sandbox.lumeo.local';

export const buildSandboxHtml = (runtimeScript: string): string => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script>
${runtimeScript}
</script>
</body>
</html>`;
