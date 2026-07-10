#define AppName "GPX Motion"
#define AppVersion GetEnv("APP_VERSION")
#define AppExeName "gpx-motion.exe"

[Setup]
AppId={{43DB3FE1-D46F-4743-B5B6-7705DE478EAC}
AppName={#AppName}
AppVersion={#AppVersion}
DefaultDirName={autopf}\GPX Motion
DefaultGroupName=GPX Motion
OutputDir=..\..\release
OutputBaseFilename=GPX-Motion-{#AppVersion}-Windows-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\{#AppExeName}

[Files]
Source: "gpx-motion.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\GPX Motion"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\GPX Motion"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; GroupDescription: "Дополнительные значки:"; Flags: unchecked

[Run]
Filename: "{app}\{#AppExeName}"; Description: "Запустить GPX Motion"; Flags: nowait postinstall skipifsilent
