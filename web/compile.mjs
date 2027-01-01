import {stripTypeScriptTypes} from "node:module";
import {readdirSync, readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {join, dirname} from "node:path";

const [input, output] = process.argv.slice(2);
for (const name of readdirSync(input, {recursive:true})) {
    if (!name.endsWith(".ts")) continue;
    const js = stripTypeScriptTypes(readFileSync(join(input,name),"utf8"), {mode:"transform"});
    const target = join(output,name.replace(/\.ts$/, ".js"));
    mkdirSync(dirname(target), {recursive:true});
    writeFileSync(target, js.replace(/\.ts(["'])/g, ".js$1"));
}
