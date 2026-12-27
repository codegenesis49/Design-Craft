# Loads the ESRGAN weights without torch and writes them as an ONNX graph.
import zipfile,pickle,io,numpy as np,onnx,collections,sys
from onnx import helper as H, numpy_helper as N, TensorProto as T
def load(p):
    z=zipfile.ZipFile(p); base=[n for n in z.namelist() if n.endswith('data.pkl')][0][:-8]
    kinds={'FloatStorage':np.float32,'HalfStorage':np.float16,'LongStorage':np.int64}
    class U(pickle.Unpickler):
        def find_class(s,m,n):
            if n in kinds: return n
            if n=='_rebuild_tensor_v2': return lambda st,off,size,stride,*a: np.lib.stride_tricks.as_strided(st[off:],size,[x*st.itemsize for x in stride]).copy()
            if n=='OrderedDict': return collections.OrderedDict
            raise pickle.UnpicklingError(m+'.'+n)
        def persistent_load(s,i): return np.frombuffer(z.read(base+'data/'+i[2]),kinds[i[1]])
    d=U(io.BytesIO(z.read(base+'data.pkl'))).load()
    return d.get('params_ema') or d.get('params') or d
w=load('net/anime6b.pth'); print(len(w))
nodes=[];ini=[];n=[0]
def nm(): n[0]+=1; return f't{n[0]}'
def add(op,i,**k): o=nm(); nodes.append(H.make_node(op,i,[o],**k)); return o
def conv(x,k):
    for s in('weight','bias'): ini.append(N.from_array(w[f'{k}.{s}'].astype(np.float32),f'{k}.{s}'))
    return add('Conv',[x,k+'.weight',k+'.bias'],pads=[1,1,1,1])
lr=lambda x: add('LeakyRelu',[x],alpha=.2)
ini.append(N.from_array(np.float32(.2),'c'));ini.append(N.from_array(np.float32([1,1,2,2]),'s2'))
sc=lambda x,y: add('Add',[add('Mul',[x,'c']),y])
def rdb(x,k):
    f=[x]
    for i in range(1,5): f.append(lr(conv(f[0] if i==1 else add('Concat',list(f),axis=1),f'{k}.conv{i}')))
    return sc(conv(add('Concat',f,axis=1),f'{k}.conv5'),x)
f=conv('x','conv_first');b=f
for i in range(6):
    r=b
    for j in(1,2,3): r=rdb(r,f'body.{i}.rdb{j}')
    b=sc(r,b)
f=add('Add',[f,conv(b,'conv_body')])
for k in('conv_up1','conv_up2'): f=lr(conv(add('Resize',[f,'','s2'],mode='nearest',nearest_mode='floor',coordinate_transformation_mode='asymmetric'),k))
o=conv(lr(conv(f,'conv_hr')),'conv_last')
g=H.make_graph(nodes,'g',[H.make_tensor_value_info('x',T.FLOAT,[1,3,None,None])],[H.make_tensor_value_info(o,T.FLOAT,None)],ini)
onnx.save(H.make_model(g,opset_imports=[H.make_opsetid('',13)],ir_version=8),'net/up.onnx')
