<#
.SYNOPSIS
PowerShell runner for standalone skill repository sql-connection-pooling-pgbouncer.
#>
[CmdletBinding()]
param(
    [ValidateSet('Info', 'Checklist', 'Template', 'Validate', 'InstallLocal')]
    [string]$Mode = 'Info',
    [string]$Path = '',
    [string]$TargetDir = '.agents/skills/sql-connection-pooling-pgbouncer'
)

$ErrorActionPreference = 'Stop'
$SkillId = '057'
$SkillSlug = 'sql-connection-pooling-pgbouncer'
$RepoUrl = 'https://github.com/vbc-official/sql-connection-pooling-pgbouncer.git'

$RequiredInputs = @(
    @{ Field = 'Database Hardware'; Detail = 'vCPU count, RAM, storage IOPS, and PostgreSQL max_connections.' },
    @{ Field = 'Application Topology'; Detail = 'Number of service replicas/pods, serverless concurrency, and ORM/driver stack.' },
    @{ Field = 'Workload Characteristics'; Detail = 'Average query duration, transaction duration, and presence of LISTEN/NOTIFY or advisory locks.' },
    @{ Field = 'PgBouncer Version'; Detail = 'PgBouncer version (1.21+ supports protocol-level prepared statements in transaction mode).' }
)
$Checklist = @(
    'pgbouncer.ini configuration with pool_mode, sizing limits, and timeout guards.',
    'Connection budget spreadsheet mapping pods/workers -> PgBouncer -> PostgreSQL max_connections.',
    'Driver/ORM configuration snippet (prepared statements, SSL, connect_timeout).',
    'Monitoring queries and alert thresholds for SHOW POOLS (cl_waiting, maxwait).'
)

switch ($Mode) {
    'Info' {
        [PSCustomObject]@{
            Id = $SkillId
            Slug = $SkillSlug
            Title = 'Database Connection Pooling Sizing and PgBouncer Configuration'
            Category = 'Database & SQL Engineering'
            RequiredInputs = $RequiredInputs.Count
            ChecklistItems = $Checklist.Count
            CloneCommand = "git clone $RepoUrl $TargetDir"
        } | Format-List
    }
    'Checklist' {
        for ($i = 0; $i -lt $Checklist.Count; $i++) {
            Write-Output ("{0}. [ ] {1}" -f ($i + 1), $Checklist[$i])
        }
    }
    'Template' {
        $outPath = if ($Path) { $Path } else { "$SkillSlug-input.json" }
        $tpl = [ordered]@{}
        foreach ($item in $RequiredInputs) { $tpl[$item.Field] = '' }
        $tpl | ConvertTo-Json -Depth 4 | Set-Content -Path $outPath -Encoding UTF8
        Write-Output "Created template at $outPath"
    }
    'Validate' {
        if (-not $Path -or -not (Test-Path $Path)) { throw "Provide an existing JSON file via -Path." }
        $payload = Get-Content -Path $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        $missing = @()
        $present = @()
        foreach ($item in $RequiredInputs) {
            $f = $item.Field
            $val = $payload.$f
            if ($null -eq $val -or [string]::IsNullOrWhiteSpace([string]$val)) { $missing += $f } else { $present += $f }
        }
        [PSCustomObject]@{ Skill = $SkillSlug; Ready = ($missing.Count -eq 0); Present = $present; Missing = $missing } | ConvertTo-Json -Depth 4
        if ($missing.Count -gt 0) { exit 2 }
    }
    'InstallLocal' {
        git clone $RepoUrl $TargetDir
    }
}
