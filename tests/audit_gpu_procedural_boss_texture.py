"""Compile the actual shipped WebGL1 shaders in Mesa EGL GLES2, render 19 pigment variants.
Not a browser/device WebGL visual test. No external downloads or modifications to gameplay."""
from ctypes import *
from pathlib import Path
from PIL import Image, ImageDraw
import re, hashlib, sys, json
R=Path(__file__).resolve().parents[1]
E=CDLL('libEGL.so.1')
E.eglGetProcAddress.argtypes=[c_char_p];E.eglGetProcAddress.restype=c_void_p
proc=lambda name,restype,*argtypes: CFUNCTYPE(restype,*argtypes)(E.eglGetProcAddress(name.encode()))
get_display=proc('eglGetPlatformDisplayEXT',c_void_p,c_uint,c_void_p,c_void_p)
disp=get_display(0x31DD,None,None)
assert disp,'Mesa EGL surfaceless unavailable'
E.eglInitialize.argtypes=[c_void_p,POINTER(c_int),POINTER(c_int)];E.eglInitialize.restype=c_uint
ma,mi=c_int(),c_int();assert E.eglInitialize(disp,byref(ma),byref(mi))
E.eglChooseConfig.argtypes=[c_void_p,POINTER(c_int),POINTER(c_void_p),c_int,POINTER(c_int)];E.eglChooseConfig.restype=c_uint
conf=c_void_p();count=c_int()
attrs=(c_int*7)(0x3040,4,0x3033,1,0x3024,8,0x3038)
assert E.eglChooseConfig(disp,attrs,byref(conf),1,byref(count)) and count.value
E.eglBindAPI.argtypes=[c_uint];E.eglBindAPI.restype=c_uint;assert E.eglBindAPI(0x30A0)
E.eglCreateContext.argtypes=[c_void_p,c_void_p,c_void_p,POINTER(c_int)];E.eglCreateContext.restype=c_void_p
context=E.eglCreateContext(disp,conf,None,(c_int*3)(0x3098,2,0x3038));assert context
E.eglCreatePbufferSurface.argtypes=[c_void_p,c_void_p,POINTER(c_int)];E.eglCreatePbufferSurface.restype=c_void_p
SZ=128
surf=E.eglCreatePbufferSurface(disp,conf,(c_int*5)(0x3057,SZ,0x3056,SZ,0x3038));assert surf
E.eglMakeCurrent.argtypes=[c_void_p,c_void_p,c_void_p,c_void_p];E.eglMakeCurrent.restype=c_uint
assert E.eglMakeCurrent(disp,surf,surf,context)
# GLES interface from active EGL context; OpenGL ES 2.0 calls.
glCreateShader=proc('glCreateShader',c_uint,c_uint)
glShaderSource=proc('glShaderSource',None,c_uint,c_int,POINTER(c_char_p),POINTER(c_int))
glCompileShader=proc('glCompileShader',None,c_uint)
glGetShaderiv=proc('glGetShaderiv',None,c_uint,c_uint,POINTER(c_int))
glGetShaderInfoLog=proc('glGetShaderInfoLog',None,c_uint,c_int,POINTER(c_int),c_void_p)
glCreateProgram=proc('glCreateProgram',c_uint)
glAttachShader=proc('glAttachShader',None,c_uint,c_uint)
glLinkProgram=proc('glLinkProgram',None,c_uint)
glGetProgramiv=proc('glGetProgramiv',None,c_uint,c_uint,POINTER(c_int))
glGetProgramInfoLog=proc('glGetProgramInfoLog',None,c_uint,c_int,POINTER(c_int),c_void_p)
glUseProgram=proc('glUseProgram',None,c_uint)
glGetAttribLocation=proc('glGetAttribLocation',c_int,c_uint,c_char_p)
glGetUniformLocation=proc('glGetUniformLocation',c_int,c_uint,c_char_p)
glUniform1i=proc('glUniform1i',None,c_int,c_int)
glUniform1f=proc('glUniform1f',None,c_int,c_float)
glUniform3f=proc('glUniform3f',None,c_int,c_float,c_float,c_float)
glUniformMatrix4fv=proc('glUniformMatrix4fv',None,c_int,c_int,c_uint,POINTER(c_float))
glGenBuffers=proc('glGenBuffers',None,c_int,POINTER(c_uint))
glBindBuffer=proc('glBindBuffer',None,c_uint,c_uint)
glBufferData=proc('glBufferData',None,c_uint,c_ssize_t,c_void_p,c_uint)
glEnableVertexAttribArray=proc('glEnableVertexAttribArray',None,c_uint)
glVertexAttribPointer=proc('glVertexAttribPointer',None,c_uint,c_int,c_uint,c_uint,c_int,c_void_p)
glGenTextures=proc('glGenTextures',None,c_int,POINTER(c_uint))
glActiveTexture=proc('glActiveTexture',None,c_uint)
glBindTexture=proc('glBindTexture',None,c_uint,c_uint)
glTexParameteri=proc('glTexParameteri',None,c_uint,c_uint,c_int)
glTexImage2D=proc('glTexImage2D',None,c_uint,c_int,c_int,c_int,c_int,c_int,c_uint,c_uint,c_void_p)
glViewport=proc('glViewport',None,c_int,c_int,c_int,c_int)
glClearColor=proc('glClearColor',None,c_float,c_float,c_float,c_float)
glClear=proc('glClear',None,c_uint)
glDrawArrays=proc('glDrawArrays',None,c_uint,c_int,c_int)
glReadPixels=proc('glReadPixels',None,c_int,c_int,c_int,c_int,c_uint,c_uint,c_void_p)
glFinish=proc('glFinish',None)
glGetError=proc('glGetError',c_uint)
glGetString=proc('glGetString',c_char_p,c_uint)
js=(R/'src/01-webgl-shaders.js').read_text()
programParts=[]
for kind,name in [(0x8B31,'VS'),(0x8B30,'FS')]:
 m=re.search(r'const '+name+r'=`([\s\S]*?)`;',js)
 assert m,('Missing shader',name)
 data=m.group(1).encode()
 sh=glCreateShader(kind);raw=c_char_p(data);length=c_int(len(data))
 glShaderSource(sh,1,byref(raw),byref(length));glCompileShader(sh)
 status=c_int();glGetShaderiv(sh,0x8B81,byref(status))
 if status.value!=1:
  buf=create_string_buffer(8192);leng=c_int();glGetShaderInfoLog(sh,8192,byref(leng),buf)
  raise RuntimeError(name+' failed '+buf.value.decode('utf8','replace'))
 programParts.append(sh)
program=glCreateProgram()
for part in programParts:glAttachShader(program,part)
glLinkProgram(program)
status=c_int();glGetProgramiv(program,0x8B82,byref(status))
if status.value!=1:
 buf=create_string_buffer(8192);leng=c_int();glGetProgramInfoLog(program,8192,byref(leng),buf)
 raise RuntimeError('Link failed '+buf.value.decode('utf8','replace'))
glUseProgram(program)
# Simple planar armor plate with the *actual* shader's local-coordinate pattern.
pts=[(-.95,-.95),(.95,-.95),(.95,.95),(-.95,-.95),(.95,.95),(-.95,.95)]
V=[]
for x,y in pts:V.extend([x,y,0,0,0,1,.50,.50,.50,0])
arr=(c_float*len(V))(*V);buf=c_uint();glGenBuffers(1,byref(buf));glBindBuffer(0x8892,buf)
glBufferData(0x8892,sizeof(arr),cast(arr,c_void_p),0x88E4)
for name,size,offset in [('aPos',3,0),('aNorm',3,12),('aCol',3,24),('aEmit',1,36)]:
 loc=glGetAttribLocation(program,name.encode());assert loc>=0,(name,loc)
 glEnableVertexAttribArray(loc);glVertexAttribPointer(loc,size,0x1406,0,40,c_void_p(offset))
# Uniform gray atlases: isolate custom boss texture in fragment shader.
N=32
atlas_al=(c_ubyte*(N*N*4))(*([180,180,180,175]*(N*N)))
atlas_nm=(c_ubyte*(N*N*4))(*([128,128,250,255]*(N*N)))
textures=[]
for unit,data in enumerate([atlas_al,atlas_nm]):
 tex=c_uint();glGenTextures(1,byref(tex));glActiveTexture(0x84C0+unit);glBindTexture(0x0DE1,tex)
 glTexParameteri(0x0DE1,0x2801,0x2601);glTexParameteri(0x0DE1,0x2800,0x2601)
 glTexParameteri(0x0DE1,0x2802,0x2901);glTexParameteri(0x0DE1,0x2803,0x2901)
 glTexImage2D(0x0DE1,0,0x1908,N,N,0,0x1908,0x1401,cast(data,c_void_p))
 textures.append(tex)
for name,v in [('uMatAlbedo',0),('uMatNormal',1)]:glUniform1i(glGetUniformLocation(program,name.encode()),v)
identity=(c_float*16)(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)
for name in ['uProj','uView','uModel']:glUniformMatrix4fv(glGetUniformLocation(program,name.encode()),1,0,identity)
for name,v in [('uEye',(0,0,4)),('uFog',(.015,.025,.035)),('uAccent',(.2,.3,.3)),('uTint',(1,1,1)),('uCamDir',(0,0,-1))]:
 glUniform3f(glGetUniformLocation(program,name.encode()),*v)
for name,v in [('uLampPos[0]',(1,4,2)),('uLampPos[1]',(-2,3,1)),('uLampPos[2]',(2,3,-3))]:
 glUniform3f(glGetUniformLocation(program,name.encode()),*v)
for name,v in [('uQuality',2),('uTime',1),('uShotFlash',0),('uMatOverride',4),('uRobotDamage',0),('uGlow',0)]:glUniform1f(glGetUniformLocation(program,name.encode()),v)
glViewport(0,0,SZ,SZ)
outputs=[];groups=[]
for i in [-1,*range(19)]:
 glUniform1f(glGetUniformLocation(program,b'uBossStyle'),float(i))
 glUniform3f(glGetUniformLocation(program,b'uBossAccent'),1,1,1) # identical mark color: isolate geometry/pattern differences
 glClearColor(0,0,0,1);glClear(0x4000)
 glDrawArrays(0x0004,0,len(pts));glFinish()
 pix=(c_ubyte*(SZ*SZ*4))();glReadPixels(0,0,SZ,SZ,0x1908,0x1401,cast(pix,c_void_p))
 if err:=glGetError():raise RuntimeError('GL error: '+hex(err))
 output=bytes(pix);outputs.append(output)
 img=Image.frombytes('RGBA',(SZ,SZ),output).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 groups.append(img.convert('RGB'))
# Compute same-color unique texture styles and patterned vs no custom style.
roi=lambda b:bytes(v for y in range(15,SZ-15) for x in range(15,SZ-15) for v in b[(y*SZ+x)*4:(y*SZ+x)*4+3])
hashes=[hashlib.sha256(roi(a)).hexdigest() for a in outputs]
uniq=len(set(hashes[1:]));baseline=roi(outputs[0]);changed=[]
for blob in map(roi,outputs[1:]):
 changed.append(sum(a!=b for a,b in zip(blob,baseline)))
canvas=Image.new('RGB',(5*SZ,4*(SZ+24)),(10,19,30))
d=ImageDraw.Draw(canvas)
for idx,im in enumerate(groups):
 x=(idx%5)*SZ;y=(idx//5)*(SZ+24)
 canvas.paste(im,(x,y));d.text((x+5,y+SZ+4),('NO BOSS' if idx==0 else 'BOSS '+str(idx).zfill(2)),fill='white')
out=R/'description/audits/STAGE168_GPU_BOSS_MATERIAL_SAMPLES.png';canvas.save(out)
# A covered central crop must have no black/undefined pixels at quality 2.
# Baseline Stage167 high-quality BRDF had thousands of invalid black pixels.
zero_pixels=[sum(1 for j in range(0,len(a),3) if a[j:j+3]==b'\x00\x00\x00') for a in map(roi,outputs)]
res={'renderer':glGetString(0x1F02).decode(),'compiled':True,'linked':True,
 'glsl_es_major':2,'quality':2,'color_identical':True,'rendered_styles':19,
 'unique_textures':uniq,'zero_rgb_pixels_per_style_in_center_roi':zero_pixels,
 'different_color_channels_vs_no_style':changed,'png':out.name}
(R/'description/audits/STAGE168_GPU_SHADER_AUDIT.json').write_text(json.dumps(res,ensure_ascii=False,indent=2))
print(json.dumps(res,ensure_ascii=False,indent=2),flush=True)
assert uniq==19 and all(x>100 for x in changed) and all(x==0 for x in zero_pixels),res
