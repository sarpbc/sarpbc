!define PREVIOUS_PRODUCTNAME "sarpbc Clipper"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"

!macro NSIS_HOOK_POSTINSTALL
  ReadRegStr $R0 SHCTX "Software\${MANUFACTURER}\${PREVIOUS_PRODUCTNAME}" ""
  ${If} $R0 != ""
  ${AndIf} $R0 != $INSTDIR
    RMDir /r /REBOOTOK "$R0"
    DeleteRegKey SHCTX "Software\${MANUFACTURER}\${PREVIOUS_PRODUCTNAME}"
    DeleteRegKey SHCTX "${WINDOWSUNINSTKEY}\${PREVIOUS_PRODUCTNAME}"
    Delete "$SMPROGRAMS\${PREVIOUS_PRODUCTNAME}.lnk"
    Delete "$DESKTOP\${PREVIOUS_PRODUCTNAME}.lnk"
  ${EndIf}

  ReadRegStr $R1 HKCU "${RUN_KEY}" "${PREVIOUS_PRODUCTNAME}"
  ${If} $R1 != ""
    DeleteRegValue HKCU "${RUN_KEY}" "${PREVIOUS_PRODUCTNAME}"
    WriteRegStr HKCU "${RUN_KEY}" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe" --hidden'
  ${EndIf}
!macroend
