import { mount, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import { MobileShelf } from "./MobileShelf";
const albums = ["日光", "湖岸", "远方", "夜色"].map((name, i) => ({ id: String(i), name, photoIds: [] }));
export default function Preview() {
  const selected = signal("0"), visible = signal(true);
  return <View style={{ flex: 1, backgroundColor: "#efede8", padding: 14 }}>
    <Text style={{ fontSize: 28 }}>Still</Text>
    <MobileShelf albums={albums} selected={selected()} visible={visible()} photo={() => undefined} count={() => "0 张照片"} select={id => selected.set(id)} open={() => visible.set(false)} />
    <If when={!visible()}><Button accessibilityLabel="返回" onPress={() => visible.set(true)}><Text>返回</Text></Button><Text testID="opened-album">相册已打开</Text></If>
  </View>;
}

mount(Preview);
