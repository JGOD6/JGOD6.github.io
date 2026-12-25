' Launch the local writing admin (admin/server.mjs) with no console window.
' Called by myblog_admin_autostart.bat ("start now") and by the Startup shortcut.
' Output is appended to admin\server.log -- check that file when something fails.
' This script writes its own start/skip/error notes to admin\daemon.log instead:
' node holds server.log open with ">>", a second writer there fails silently.
' Keep this file pure ASCII: cscript/wscript reads .vbs as ANSI, so non-ASCII
' comments break parsing on a GBK system.
Option Explicit

Dim fso, sh, here, root, logFile, daemonLog, code, cmd

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

here = fso.GetParentFolderName(WScript.ScriptFullName)
root = fso.GetParentFolderName(here)
logFile = fso.BuildPath(here, "server.log")
daemonLog = fso.BuildPath(here, "daemon.log")

RotateLog daemonLog
AppendLine daemonLog, "[" & Stamp() & "] daemon start, root=" & root

' Single instance: if 8787 already listens, do nothing. Logon autostart plus a
' manual double-click would otherwise spawn a second node that dies on EADDRINUSE.
If PortBusy(8787) Then
  AppendLine daemonLog, "[" & Stamp() & "] port 8787 already listening, skip"
  WScript.Quit 0
End If

If Not fso.FileExists(fso.BuildPath(here, "server.mjs")) Then
  AppendLine daemonLog, "[" & Stamp() & "] ERROR: server.mjs not found next to daemon.vbs"
  WScript.Quit 1
End If

' node must be on PATH; if not, log it instead of popping a dialog at logon
code = sh.Run("cmd /c node -v", 0, True)
If code <> 0 Then
  AppendLine daemonLog, "[" & Stamp() & "] ERROR: node not found in PATH"
  WScript.Quit 1
End If

sh.CurrentDirectory = root
cmd = "cmd /c node """ & fso.BuildPath(here, "server.mjs") & """ >> """ & logFile & """ 2>&1"

' 0 = hidden window, False = do not wait for it
sh.Run cmd, 0, False

Sub AppendLine(path, text)
  Dim f
  On Error Resume Next
  Set f = fso.OpenTextFile(path, 8, True)
  If Err.Number = 0 Then
    f.WriteLine text
    f.Close
  End If
  On Error GoTo 0
End Sub

' Port check via netstat + findstr: exit code 0 means someone is listening.
Function PortBusy(port)
  Dim rc
  rc = sh.Run("cmd /c netstat -ano -p tcp | findstr LISTENING | findstr :" & port, 0, True)
  PortBusy = (rc = 0)
End Function

' Keep the log from growing forever while the daemon stays resident.
Sub RotateLog(path)
  On Error Resume Next
  If fso.FileExists(path) Then
    If fso.GetFile(path).Size > 1048576 Then
      If fso.FileExists(path & ".1") Then fso.DeleteFile path & ".1", True
      fso.MoveFile path, path & ".1"
    End If
  End If
  On Error GoTo 0
End Sub

' ASCII timestamp: Now would print the localized am/pm (GBK bytes) into an UTF-8 log
Function Stamp()
  Dim d
  d = Now
  Stamp = Year(d) & "-" & Right("0" & Month(d), 2) & "-" & Right("0" & Day(d), 2) & " " & _
          Right("0" & Hour(d), 2) & ":" & Right("0" & Minute(d), 2) & ":" & Right("0" & Second(d), 2)
End Function
