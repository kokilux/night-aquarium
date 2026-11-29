// Build-time replacement for PreviewBackup in the normal distribution.
// Deliberately no fetch, server metadata, URL, cloud sync or automatic retry.
export class PreviewBackup{
 constructor(){this.status='local';this.revision=null;this.remote=null;this.dirty=false;}
 label(){return '端末内だけに保存します。機種変更や復旧にはJSONを書き出して保管してください。';}
 async connect(){}
 changed(){}
 async flush(){}
 chooseLocal(){return false;}
 chooseRemote(){return false;}
}
