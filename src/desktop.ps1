param(
 [long]$Handle,
 [int]$X, [int]$Y, [int]$Width, [int]$Height,
 [switch]$SelfTest
)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Desktop {
 const int STYLE=-16, EXSTYLE=-20, CHILD=0x40000000, POPUP=unchecked((int)0x80000000), TOPMOST=8;
 const uint NOACTIVATE=0x10, FRAMECHANGED=0x20, NOMOVE=2, NOSIZE=1;
 [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X,Y; }
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c,string n);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p,IntPtr a,string c,string n);
 [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr SetParent(IntPtr h,IntPtr p);
 [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll", EntryPoint="GetWindowLongW")] static extern int GetWindowLong(IntPtr h,int index);
 [DllImport("user32.dll", EntryPoint="SetWindowLongW", SetLastError=true)] static extern int SetWindowLong(IntPtr h,int index,int value);
 [DllImport("user32.dll", SetLastError=true)] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int z,uint flags);
 [DllImport("user32.dll", SetLastError=true)] static extern bool ScreenToClient(IntPtr h,ref POINT pt);
 [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint ex,string cls,string name,uint style,int x,int y,int w,int ht,IntPtr parent,IntPtr menu,IntPtr inst,IntPtr data);
 [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);
 [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int cmd);
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

 public static bool SameProcess(IntPtr a,IntPtr b) {
  uint x,y; GetWindowThreadProcessId(a,out x);GetWindowThreadProcessId(b,out y);
  return x!=0 && x==y;
 }
 public static bool Attached(IntPtr child,IntPtr host) {
  int style=GetWindowLong(child,STYLE);
  return IsWindow(child)&&IsWindow(host)&&GetParent(child)==host
   &&(style&CHILD)!=0&&(style&POPUP)==0&&(GetWindowLong(child,EXSTYLE)&TOPMOST)==0;
 }
 public static void Attach(IntPtr child,IntPtr host,IntPtr after,int x,int y,int w,int h) {
  if(!IsWindow(child)||!IsWindow(host)||w<=0||h<=0)throw new InvalidOperationException("Invalid window");
  ShowWindow(child,0); // hide before modifying the HWND
  try {
   if(GetParent(child)==IntPtr.Zero)
    if(!SetWindowPos(child,new IntPtr(-2),0,0,0,0,NOACTIVATE|NOMOVE|NOSIZE))throw new InvalidOperationException("Unable to clear topmost");
   SetWindowLong(child,STYLE,(GetWindowLong(child,STYLE)&~POPUP)|CHILD);
   if(GetParent(child)!=host)SetParent(child,host);
   if(GetParent(child)!=host)throw new InvalidOperationException("SetParent failed");
   POINT p=new POINT {X=x,Y=y};
   if(!ScreenToClient(host,ref p))throw new InvalidOperationException("ScreenToClient failed");
   if(!SetWindowPos(child,after,p.X,p.Y,w,h,NOACTIVATE|FRAMECHANGED))throw new InvalidOperationException("SetWindowPos failed");
   if(!Attached(child,host))throw new InvalidOperationException("Desktop invariant failed");
  } catch { ShowWindow(child,0); throw; }
 }
 public static void SelfTest() {
  IntPtr parent=CreateWindowEx(0,"STATIC","test parent",0,0,0,500,500,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
  IntPtr child=CreateWindowEx(8,"STATIC","test child",0x80000000,0,0,100,100,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
  try {
   Attach(child,parent,new IntPtr(1),20,20,100,100);
   if(!Attached(child,parent)||IsWindowVisible(child))throw new InvalidOperationException("Self test failed");
  } finally { if(child!=IntPtr.Zero)DestroyWindow(child);if(parent!=IntPtr.Zero)DestroyWindow(parent); }
 }
}
'@
[void][Desktop]::SetThreadDpiAwarenessContext([IntPtr](-4))
if($SelfTest){[Desktop]::SelfTest(); Write-Output 'Native parenting invariant passed'; exit 0}
$h=[IntPtr]$Handle
$p=[Desktop]::FindWindow('Progman',$null)
if($p -eq [IntPtr]::Zero){throw 'Explorer desktop host unavailable'}
$r=[IntPtr]::Zero
# Explorer implementation detail: request its wallpaper host, never use a random app window.
[void][Desktop]::SendMessageTimeout($p,0x052C,[IntPtr]::Zero,[IntPtr]::Zero,2,1000,[ref]$r)
$hostWindow=[IntPtr]::Zero
$after=[IntPtr]1
$icons=[Desktop]::FindWindowEx($p,[IntPtr]::Zero,'SHELLDLL_DefView',$null)
# Modern Windows 11: an icon container directly inside Progman.
if($icons -ne [IntPtr]::Zero){
 $hostWindow=$p
 $after=$icons
} else {
 # Classic shell layout: the desktop's icon host is a top-level WorkerW.
 $a=[IntPtr]::Zero
 while($true){
  $a=[Desktop]::FindWindowEx([IntPtr]::Zero,$a,'WorkerW',$null)
  if($a -eq [IntPtr]::Zero){break}
  if([Desktop]::FindWindowEx($a,[IntPtr]::Zero,'SHELLDLL_DefView',$null) -ne [IntPtr]::Zero -and [Desktop]::SameProcess($a,$p)){
   $candidate=[Desktop]::FindWindowEx([IntPtr]::Zero,$a,'WorkerW',$null)
   if($candidate -ne [IntPtr]::Zero -and [Desktop]::SameProcess($candidate,$p) -and [Desktop]::FindWindowEx($candidate,[IntPtr]::Zero,'SHELLDLL_DefView',$null) -eq [IntPtr]::Zero){$hostWindow=$candidate}
   break
  }
 }
}
if($hostWindow -eq [IntPtr]::Zero -or -not [Desktop]::IsWindowVisible($hostWindow) -or -not [Desktop]::SameProcess($hostWindow,$p)){throw 'Safe desktop host unavailable'}
[Desktop]::Attach($h,$hostWindow,$after,$X,$Y,$Width,$Height)
Write-Output 'DESKTOP_ATTACHED'
