export async function postMotion(path,key,data={},options={}) {
    const response = await fetch(`/__motion/${path}`,{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({key,...data}),...options
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? `连接失败 (${response.status})`);
    return result;
}
