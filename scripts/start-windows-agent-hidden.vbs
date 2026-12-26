' Silently launches the ULTRON Windows Companion Agent in the background (no console flash).
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
projectRoot = fso.GetParentFolderName(scriptDir)
shell.CurrentDirectory = projectRoot
shell.Run "node scripts\windows-agent.mjs", 0, False
