param([long]$Handle,[switch]$Detach)
Add-Type @'
using System; using System.Runtime.InteropServices;
public class Desktop {
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c,string n);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p,IntPtr a,string c,string n);
 [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr h,IntPtr p);
 [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int z,uint flags);
 [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);
}
'@
$h=[IntPtr]$Handle
if($Detach){[void][Desktop]::SetParent($h,[IntPtr]::Zero); exit}
$p=[Desktop]::FindWindow('Progman',$null); $r=[IntPtr]::Zero
[void][Desktop]::SendMessageTimeout($p,0x052C,[IntPtr]::Zero,[IntPtr]::Zero,2,1000,[ref]$r)
$a=[IntPtr]::Zero; $target=[IntPtr]::Zero
while($true){$a=[Desktop]::FindWindowEx([IntPtr]::Zero,$a,'WorkerW',$null); if($a -eq [IntPtr]::Zero){break}; if([Desktop]::FindWindowEx($a,[IntPtr]::Zero,'SHELLDLL_DefView',$null) -ne [IntPtr]::Zero){$target=[Desktop]::FindWindowEx([IntPtr]::Zero,$a,'WorkerW',$null);break}}
if($target -eq [IntPtr]::Zero){throw 'Desktop host unavailable'}
[void][Desktop]::SetParent($h,$target)
if([Desktop]::GetParent($h) -ne $target){throw 'Desktop attach failed'}
