export enum StartCause {
  NoPackage = 'no_package',
  NoScript = 'no_script',
  InstallFailed = 'install_failed',
  InstallCancelled = 'install_cancelled',
  InstallSkipped = 'install_skipped',
  MissingDeps = 'missing_deps',
  PortInUse = 'port_in_use',
  MissingModule = 'missing_module',
  Syntax = 'syntax',
  Exited = 'exited',
  Timeout = 'timeout',
  Unreachable = 'unreachable',
  AttachDeclined = 'attach_declined',
  NotWeb = 'not_web',
  NeedsEnv = 'needs_env',
  BuildFailed = 'build_failed',
  ChildExited = 'child_exited'
}
