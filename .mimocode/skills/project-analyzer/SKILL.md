---
name: project-analyzer
description: Analyze a codebase and generate a compact CLAUDE.md file for future AI sessions
trigger: /analyze-project
---

# /analyze-project

Analyze the current codebase and generate a `CLAUDE.md` file that helps future AI sessions understand the project structure, commands, conventions, and gotchas.

## Usage

```
/analyze-project                    # Analyze current directory
/analyze-project <path>             # Analyze specific path
/analyze-project --update           # Update existing CLAUDE.md
/analyze-project --verbose          # Show detailed analysis steps
```

## What this skill does

1. **Project Detection**: Identifies project type, framework, and structure
2. **Command Discovery**: Finds build, dev, test, and other relevant commands
3. **Architecture Analysis**: Maps frontend/backend structure, key files, and data flow
4. **Convention Extraction**: Identifies coding style, patterns, and conventions
5. **Gotcha Identification**: Finds common pitfalls and important notes
6. **CLAUDE.md Generation**: Creates a compact, actionable guidance file

## Step-by-step process

### Step 1 - Detect project type

```powershell
# Check for common project files
$projectFiles = @(
    "package.json", "tsconfig.json", "vite.config.ts",
    "Cargo.toml", "go.mod", "pyproject.toml",
    "docker-compose.yml", "Dockerfile",
    ".gitignore", "README.md"
)

$found = @{}
foreach ($file in $projectFiles) {
    if (Test-Path $file) {
        $found[$file] = $true
    }
}

# Determine project type
if ($found["package.json"]) {
    $packageJson = Get-Content "package.json" | ConvertFrom-Json
    Write-Host "Project: $($packageJson.name ?? 'Node.js project')"
    Write-Host "Package manager: $(if (Test-Path 'yarn.lock') {'yarn'} elseif (Test-Path 'pnpm-lock.yaml') {'pnpm'} else {'npm'})"
} elseif ($found["pyproject.toml"]) {
    Write-Host "Project: Python project"
} elseif ($found["Cargo.toml"]) {
    Write-Host "Project: Rust project"
} elseif ($found["go.mod"]) {
    Write-Host "Project: Go project"
}
```

### Step 2 - Discover commands

```powershell
# For Node.js projects
if ($found["package.json"]) {
    $packageJson = Get-Content "package.json" | ConvertFrom-Json
    $scripts = $packageJson.scripts
    
    Write-Host "`nAvailable commands:"
    foreach ($script in $scripts.PSObject.Properties) {
        Write-Host "  $($script.Name): $($script.Value)"
    }
    
    # Detect common patterns
    $commands = @{
        dev = $scripts.dev
        build = $scripts.build
        test = $scripts.test
        lint = $scripts.lint
        format = $scripts.format
    }
}
```

### Step 3 - Analyze architecture

```powershell
# Map directory structure
$structure = @{}
$excludeDirs = @("node_modules", ".git", "dist", "build", "__pycache__")

function Map-Structure($path, $depth = 0) {
    if ($depth -gt 3) { return }
    
    $items = Get-ChildItem $path -Directory -ErrorAction SilentlyContinue | 
        Where-Object { $_.Name -notin $excludeDirs }
    
    foreach ($item in $items) {
        $relativePath = $item.FullName.Replace($path, "").TrimStart("\")
        $structure[$relativePath] = @{
            files = (Get-ChildItem $item.FullName -File).Count
            subdirs = (Get-ChildItem $item.FullName -Directory).Count
        }
        
        Map-Structure $item.FullName ($depth + 1)
    }
}

Map-Structure "."
```

### Step 4 - Extract conventions

```powershell
# Analyze code patterns
$patterns = @{}

# Check for TypeScript
if (Test-Path "tsconfig.json") {
    $tsConfig = Get-Content "tsconfig.json" | ConvertFrom-Json
    $patterns TypeScript = @{
        strict = $tsConfig.compilerOptions.strict
        paths = $tsConfig.compilerOptions.paths
    }
}

# Check for linting
if (Test-Path ".eslintrc*") {
    $patterns ESLint = $true
}
if (Test-Path ".prettierrc*") {
    $patterns Prettier = $true
}

# Check for testing
if (Test-Path "jest.config*") {
    $patterns Testing = "Jest"
} elseif (Test-Path "vitest.config*") {
    $patterns Testing = "Vitest"
} elseif (Test-Path "pytest.ini") {
    $patterns Testing = "pytest"
}
```

### Step 5 - Identify gotchas

```powershell
# Common gotchas to check
$gotchas = @()

# Check for environment variables
if (Test-Path ".env*") {
    $envFiles = Get-ChildItem ".env*" -ErrorAction SilentlyContinue
    $gotchas += "Environment variables required: $($envFiles.Name -join ', ')"
}

# Check for database
if (Test-Path "docker-compose.yml")) {
    $gotchas += "Database likely requires Docker Compose"
}

# Check for build process
if ($found["package.json"] -and $scripts.build) {
    $gotchas += "Build command: $($scripts.build)"
}
```

### Step 6 - Generate CLAUDE.md

```powershell
# Generate the file
$claudeMd = @"
# CLAUDE.md

Project guidance for AI sessions.

## Project Overview

$(if ($found["package.json"]) { "Node.js project: $($packageJson.name)" } else { "Project type: Unknown" })

## Commands

``````bash
$(foreach ($script in $scripts.PSObject.Properties) {
    "$($script.Name)`t# $($script.Value)"
})
``````

## Architecture

$(if ($structure) { 
    "Directory structure:`n" + ($structure.Keys | ForEach-Object { "- $_" } | Out-String)
} else { "Structure analysis pending" })

## Conventions

$(if ($patterns) {
    $patterns.Keys | ForEach-Object { "- $_`: $($patterns[$_])" } | Out-String
} else { "No conventions detected" })

## Gotchas

$(if ($gotchas) {
    $gotchas | ForEach-Object { "- $_" } | Out-String
} else { "No gotchas identified" })

## Key Files

$(Get-ChildItem -File | Select-Object -First 10 | ForEach-Object { "- $($_.Name)" } | Out-String)
"@

# Write to file
$claudeMd | Out-File "CLAUDE.md" -Encoding utf8
Write-Host "`nGenerated CLAUDE.md"
```

## Output

The skill generates a `CLAUDE.md` file with:
- Project overview and type
- Available commands
- Architecture summary
- Coding conventions
- Common gotchas
- Key file listing

## Validation

After generation:
1. Review the generated file for accuracy
2. Test that commands work as documented
3. Verify architecture description matches reality
4. Check that gotchas are relevant and helpful

## Customization

The skill adapts to:
- **Node.js**: npm/yarn/pnpm scripts, TypeScript config
- **Python**: pyproject.toml, pytest, virtual environments
- **Rust**: Cargo.toml, cargo commands
- **Go**: go.mod, go commands
- **Docker**: docker-compose.yml, Dockerfiles

## Tips

- Run in project root for best results
- Use `--update` to refresh existing CLAUDE.md
- Use `--verbose` to see analysis details
- Review generated file before committing

## Example

```bash
# Analyze current project
/analyze-project

# Analyze specific path
/analyze-project /path/to/project

# Update existing file
/analyze-project --update
```