; TexRay – Ergänzungen für das Installationsprogramm
; Merkt sich die im Installer gewählte Sprache (Windows-Sprachcode, z.B. 1031 = Deutsch, 1033 = Englisch).
; TexRay liest die Datei beim ersten Start und stellt die App-Sprache entsprechend ein.

!macro NSIS_HOOK_POSTINSTALL
  FileOpen $0 "$INSTDIR\sprache.txt" w
  FileWrite $0 "$LANGUAGE"
  FileClose $0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete "$INSTDIR\sprache.txt"
!macroend
