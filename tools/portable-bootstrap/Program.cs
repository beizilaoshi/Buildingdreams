using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

internal static class Program {
  internal static Process Child;
  static readonly object TraceLock=new object();
  internal static void Trace(string name){var file=Environment.GetEnvironmentVariable("ZHUMENG_BOOTSTRAP_METRICS_FILE");if(String.IsNullOrEmpty(file))return;try{lock(TraceLock)File.AppendAllText(file,"{\"event\":\""+name.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r"," ").Replace("\n"," ")+"\",\"at\":"+DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+"}\n");}catch{}}
  [STAThread] static void Main(string[] args) {
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    using(var splash=new LogoSplash()) {
      splash.Shown+=(s,e)=>Task.Run(()=> {
        try {
          var local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
          var excluded=new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);string parent,root;
          while(true){
          parent=ChooseCache(excluded);
          root=Path.Combine(parent,BuildInfo.Version+"-"+BuildInfo.Hash.Substring(0,16));
          try {using(var gate=new Mutex(false,"Local\\ZhumengPortable-"+BuildInfo.Hash.Substring(0,24))) {
            try { gate.WaitOne(); } catch(AbandonedMutexException) {}
            try {
              var complete=Path.Combine(root,".complete");
              if(!File.Exists(complete)||File.ReadAllText(complete)!=BuildInfo.Hash||!File.Exists(Path.Combine(root,"筑梦启动器.exe"))||!File.Exists(Path.Combine(root,"resources","app.asar"))) {
                Trace("extract-start");
                Extract(parent,root);
                Trace("extract-complete");
              }else Trace("cache-hit");
              RejectLink(root);
            } finally { gate.ReleaseMutex(); }
          }break;}catch(InvalidDataException){throw;}catch(IOException){excluded.Add(parent);Trace("cache-fallback");}catch(UnauthorizedAccessException){excluded.Add(parent);Trace("cache-fallback");}
          }
          var signals=Path.Combine(local,"Buildingdreams","signals");Directory.CreateDirectory(signals);RejectLink(signals);
          var ready=Path.Combine(signals,Guid.NewGuid().ToString("N"));splash.Ready=ready;
          var info=new ProcessStartInfo(Path.Combine(root,"筑梦启动器.exe")) { UseShellExecute=false, WorkingDirectory=root, Arguments=JoinArguments(args) };
          info.EnvironmentVariables["ZHUMENG_BOOTSTRAP_READY_FILE"]=ready;
          long shownAt=splash.Started;info.EnvironmentVariables["ZHUMENG_BOOTSTRAP_LOGO_SHOWN_AT"]=shownAt.ToString();
          info.EnvironmentVariables["ZHUMENG_PORTABLE_ORIGIN"]=Assembly.GetExecutingAssembly().Location;
          Child=Process.Start(info);
          Trace("child-started");
          splash.Launched=true;
        } catch(Exception error) { Trace("error: "+error.ToString());splash.BeginInvoke((Action)(()=>{splash.Hide();MessageBox.Show("筑梦启动器未能启动：\n"+error.Message,"筑梦启动器",MessageBoxButtons.OK,MessageBoxIcon.Error);splash.Close();})); }
      });
      Application.Run(splash);
    }
    if(Child!=null){try{Child.WaitForExit();Environment.ExitCode=Child.ExitCode;}catch{}}
  }
  static void RejectLink(string path){if(Directory.Exists(path)&&(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("启动缓存目录不能是链接");}
  static string ChooseCache(System.Collections.Generic.HashSet<string> excluded){
    var choices=new System.Collections.Generic.List<string>();
    var local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    if(Path.GetPathRoot(local).Equals("C:\\",StringComparison.OrdinalIgnoreCase))choices.Add(Path.Combine(local,"Buildingdreams","runtime"));
    else choices.Add("C:\\Buildingdreams\\runtime");
    var drives=DriveInfo.GetDrives();Array.Sort(drives,(a,b)=>StringComparer.OrdinalIgnoreCase.Compare(a.Name,b.Name));
    foreach(var drive in drives)if(drive.Name[0]>='D'&&drive.DriveType==DriveType.Fixed)choices.Add(Path.Combine(drive.Name,"Buildingdreams","runtime"));
    foreach(var candidate in choices){
      if(excluded.Contains(Path.GetFullPath(candidate)))continue;
      try{
        var drive=new DriveInfo(Path.GetPathRoot(candidate));if(!drive.IsReady)continue;
        var root=Path.Combine(candidate,BuildInfo.Version+"-"+BuildInfo.Hash.Substring(0,16));
        var complete=Path.Combine(root,".complete");
        bool reusable=File.Exists(complete)&&File.ReadAllText(complete)==BuildInfo.Hash&&File.Exists(Path.Combine(root,"筑梦启动器.exe"))&&File.Exists(Path.Combine(root,"resources","app.asar"));
        long required=reusable?64L*1024*1024:BuildInfo.UnpackedBytes+128L*1024*1024;
        if(drive.AvailableFreeSpace<required)continue;
        Directory.CreateDirectory(candidate);RejectLink(candidate);
        var probe=Path.Combine(candidate,Guid.NewGuid().ToString("N"));File.WriteAllText(probe,"");File.Delete(probe);
        Trace("cache-drive:"+drive.Name);return Path.GetFullPath(candidate);
      }catch{}
    }
    throw new IOException("没有找到具有足够空间和写入权限的磁盘，请至少腾出 "+((BuildInfo.UnpackedBytes+128L*1024*1024)/1024/1024)+" MB 后重试。");
  }
  static void Extract(string parent,string root) {
    var stage=Path.Combine(parent,"preparing-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(stage);
    try {
      using(var stream=OpenPayload()) {
        using(var sha=SHA256.Create()){if(Hex(sha.ComputeHash(stream))!=BuildInfo.Hash)throw new InvalidDataException("内置文件校验失败，请重新下载");}
        stream.Position=0;
        using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)) {
          foreach(var entry in zip.Entries) {
            var destination=Path.GetFullPath(Path.Combine(stage,entry.FullName.Replace('/',Path.DirectorySeparatorChar)));
            if(!destination.StartsWith(stage+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("内置路径无效");
            if(entry.FullName.EndsWith("/")){Directory.CreateDirectory(destination);continue;}
            Directory.CreateDirectory(Path.GetDirectoryName(destination));
            using(var input=entry.Open())using(var output=new FileStream(destination,FileMode.CreateNew,FileAccess.Write))input.CopyTo(output);
          }
        }
      }
      File.WriteAllText(Path.Combine(stage,".complete"),BuildInfo.Hash);
      if(Directory.Exists(root)){RejectLink(root);if(!root.StartsWith(parent+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("缓存目录无效");Directory.Move(root,root+".old-"+Guid.NewGuid().ToString("N"));}
      Directory.Move(stage,root);
    } finally {if(Directory.Exists(stage)&&stage.StartsWith(parent+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))Directory.Delete(stage,true);}
  }
  static string Hex(byte[] bytes){return BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();}
  static Stream OpenPayload(){
    var file=new FileStream(Assembly.GetExecutingAssembly().Location,FileMode.Open,FileAccess.Read,FileShare.Read);
    try{file.Seek(-32,SeekOrigin.End);var reader=new BinaryReader(file,Encoding.UTF8,true);long start=reader.ReadInt64(),length=reader.ReadInt64();var magic=Encoding.ASCII.GetString(reader.ReadBytes(16));if(magic!="ZHUMENG_PAYLOAD1"||start<1||length<1||start+length!=file.Length-32)throw new IOException("内置文件不完整");return new PayloadStream(file,start,length);}catch{file.Dispose();throw;}
  }
  static string JoinArguments(string[] args){var result=new StringBuilder();foreach(var arg in args){if(result.Length>0)result.Append(' ');result.Append('"');int slashes=0;foreach(char c in arg){if(c=='\\'){slashes++;continue;}if(c=='"')result.Append('\\',slashes*2+1);else result.Append('\\',slashes);slashes=0;result.Append(c);}result.Append('\\',slashes*2);result.Append('"');}return result.ToString();}
}

internal sealed class PayloadStream:Stream {
  readonly FileStream file;readonly long start,length;long position;
  internal PayloadStream(FileStream file,long start,long length){this.file=file;this.start=start;this.length=length;file.Position=start;}
  public override bool CanRead{get{return true;}}public override bool CanSeek{get{return true;}}public override bool CanWrite{get{return false;}}
  public override long Length{get{return length;}}public override long Position{get{return position;}set{Seek(value,SeekOrigin.Begin);}}
  public override int Read(byte[] buffer,int offset,int count){int read=file.Read(buffer,offset,(int)Math.Min(count,length-position));position+=read;return read;}
  public override long Seek(long offset,SeekOrigin origin){long target=origin==SeekOrigin.Begin?offset:origin==SeekOrigin.Current?position+offset:length+offset;if(target<0||target>length)throw new IOException("文件偏移无效");file.Position=start+target;position=target;return target;}
  public override void Flush(){}public override void SetLength(long value){throw new NotSupportedException();}public override void Write(byte[] buffer,int offset,int count){throw new NotSupportedException();}
  protected override void Dispose(bool disposing){if(disposing)file.Dispose();base.Dispose(disposing);}
}

internal sealed class LogoSplash:Form {
  internal volatile string Ready;
  internal volatile bool Launched;
  internal readonly long Started=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
  readonly Bitmap logo; readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();
  long fadeAt;
  bool painted;
  public LogoSplash(){
    FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;Width=360;Height=360;StartPosition=FormStartPosition.CenterScreen;
    using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png"))using(var original=new Bitmap(stream))logo=new Bitmap(original);
    timer.Interval=30;timer.Tick+=(s,e)=>Tick();timer.Start();
  }
  protected override CreateParams CreateParams {get {var p=base.CreateParams;p.ExStyle|=0x80000|0x80|0x08000000;return p;}}
  protected override bool ShowWithoutActivation {get{return true;}}
  void Tick(){
    if(!IsHandleCreated)return;
    long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    if(Launched&&((Ready!=null&&File.Exists(Ready))||(Program.Child!=null&&Program.Child.HasExited))&&fadeAt==0)fadeAt=now;
    if(fadeAt!=0&&now-fadeAt>=150){if(Ready!=null){File.WriteAllText(Ready+".closed","closed");try{File.Delete(Ready);}catch{}}Close();return;}
    byte opacity=fadeAt==0?(byte)255:(byte)Math.Max(0,255-(now-fadeAt)*255/150);
    using(var image=new Bitmap(Width,Height,PixelFormat.Format32bppPArgb))using(var g=Graphics.FromImage(image)){
      g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;
      double phase=(now-Started)/1000.0;
      for(int i=0;i<18;i++){double angle=phase*.65+i*Math.PI*2/18;float radius=120+(float)Math.Sin(phase+i)*5;float x=180+(float)Math.Cos(angle)*radius,y=180+(float)Math.Sin(angle)*radius;using(var glow=new SolidBrush(Color.FromArgb(30,161,190,255)))g.FillEllipse(glow,x-6,y-6,12,12);using(var dot=new SolidBrush(Color.FromArgb(170+i%3*25,196,208,255)))g.FillEllipse(dot,x-2,y-2,4,4);}
      // The source has opaque black outside its rounded badge. Clip all four
      // corners here, just as the renderer does, before drawing into the layer.
      using(var badge=new GraphicsPath()){
        const int x=98,y=98,size=164,diameter=80;
        badge.AddArc(x,y,diameter,diameter,180,90);
        badge.AddArc(x+size-diameter,y,diameter,diameter,270,90);
        badge.AddArc(x+size-diameter,y+size-diameter,diameter,diameter,0,90);
        badge.AddArc(x,y+size-diameter,diameter,diameter,90,90);badge.CloseFigure();
        var saved=g.Save();g.SetClip(badge);g.DrawImage(logo,new Rectangle(x,y,size,size));g.Restore(saved);
      }
      Layer(image,opacity);if(!painted){painted=true;Program.Trace("logo");}
    }
  }
  void Layer(Bitmap bitmap,byte opacity){IntPtr screen=GetDC(IntPtr.Zero),memory=CreateCompatibleDC(screen),handle=bitmap.GetHbitmap(Color.FromArgb(0)),old=SelectObject(memory,handle);try{var position=new POINT(Left,Top);var size=new SIZE(Width,Height);var source=new POINT(0,0);var blend=new BLEND{SourceConstantAlpha=opacity,AlphaFormat=1};UpdateLayeredWindow(Handle,screen,ref position,ref size,memory,ref source,0,ref blend,2);}finally{SelectObject(memory,old);DeleteObject(handle);DeleteDC(memory);ReleaseDC(IntPtr.Zero,screen);}}
  protected override void Dispose(bool disposing){if(disposing){timer.Dispose();logo.Dispose();}base.Dispose(disposing);}
  [StructLayout(LayoutKind.Sequential)]struct POINT{public int X,Y;public POINT(int x,int y){X=x;Y=y;}}
  [StructLayout(LayoutKind.Sequential)]struct SIZE{public int X,Y;public SIZE(int x,int y){X=x;Y=y;}}
  [StructLayout(LayoutKind.Sequential,Pack=1)]struct BLEND{public byte BlendOp,BlendFlags,SourceConstantAlpha,AlphaFormat;}
  [DllImport("user32.dll")]static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")]static extern int ReleaseDC(IntPtr h,IntPtr dc);
  [DllImport("gdi32.dll")]static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")]static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
  [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr obj);
  [DllImport("gdi32.dll")]static extern bool DeleteDC(IntPtr dc);
  [DllImport("user32.dll")]static extern bool UpdateLayeredWindow(IntPtr h,IntPtr screen,ref POINT pos,ref SIZE size,IntPtr source,ref POINT sourcePos,int key,ref BLEND blend,int flags);
}
