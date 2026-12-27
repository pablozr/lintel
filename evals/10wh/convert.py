from pathlib import Path

import numpy as np
import onnx
from bench import MODELS, verify
from onnx import helper as h
from onnx import numpy_helper as nh

base = "../models/"
verify(Path(base), MODELS)
model = onnx.load(base + "parakeet-tdt-0.6b-v3-encoder.int8.onnx")
g = model.graph
weights = {w.name: w for w in g.initializer}
integer = {"ConvInteger", "MatMulInteger"}
cast = {n.input[0]: n.output[0] for n in g.node if n.op_type == "Cast"}
targets = {n.output[0] for n in g.node if n.op_type in integer}
new = []
with open("half-weights.bin", "xb") as f:
    for n in g.node:
        if n.op_type == "Cast" and n.input[0] in targets:
            continue
        if n.op_type == "DynamicQuantizeLinear":
            x = n.input[0]
            q, scale, z = n.output
            new.append(h.make_node("Cast", [x], [q], to=10))
            g.initializer.append(nh.from_array(np.array(128, dtype="f"), scale))
        elif n.op_type in integer:
            a, w, az, wz = n.input
            v = weights[w]
            if v.data_type != 10:
                data = nh.to_array(v).astype("f") - float(
                    nh.to_array(weights[wz]).item()
                )
                data = (data / 128).astype("float16")
                onnx.external_data_helper.set_external_data(
                    v, location=f.name, offset=f.tell(), length=data.nbytes
                )
                v.ClearField("raw_data")
                v.data_type = 10
                data.tofile(f)
            out = n.output[0] + "half"
            if n.op_type == "ConvInteger":
                new.append(
                    h.make_node(
                        "Conv",
                        [a, w],
                        [out],
                        name=n.name,
                        **{
                            attr.name: h.get_attribute_value(attr)
                            for attr in n.attribute
                        },
                    )
                )
            else:
                new.append(h.make_node("MatMul", [a, w], [out], name=n.name))
            new.append(h.make_node("Cast", [out], [cast[n.output[0]]], to=1))
        else:
            new.append(n)

del g.node[:]
g.node.extend(new)
del g.value_info[:]
Path("encoder-half.onnx").write_bytes(model.SerializeToString())
onnx.checker.check_model("encoder-half.onnx")


m = onnx.load("encoder-half.onnx", load_external_data=False)
d = {w.name: w for w in m.graph.initializer}
n = 0
for k in m.graph.node:
    if k.op_type == "Conv" and k.output[0].endswith("half"):
        w = d[k.input[1]]
        assert w.dims[-1] == 1 and len(w.dims) == 3
        del w.dims[-1]
        k.op_type = "MatMul"
        del k.attribute[:]
        k.input.reverse()
        n += 1
assert n == 48
Path("encoder-mm.onnx").write_bytes(m.SerializeToString())
print(n)

onnx.checker.check_model("encoder-mm.onnx")
m = onnx.load(base + "nemo_en_titanet_small.onnx")
g = m.graph
nodes = []
valid = g.node[39]
assert valid.op_type == "Not" and valid.name.endswith("mconv.3/Not_1")
g.initializer.append(nh.from_array(np.array(0, dtype="f"), "silent_frame"))
for i, node in enumerate(g.node):
    if (
        i > 39
        and node.op_type == "Conv"
        and any(a.name == "kernel_shape" and a.ints[0] > 1 for a in node.attribute)
    ):
        out = "masked_" + str(i)
        nodes.append(
            h.make_node(
                "Where", [valid.output[0], node.input[0], "silent_frame"], [out]
            )
        )
        node.input[0] = out
    nodes.append(node)
print(len(nodes) - len(g.node))
del g.node[:]
g.node.extend(nodes)
onnx.checker.check_model(m)
onnx.save(m, "masked.onnx")
