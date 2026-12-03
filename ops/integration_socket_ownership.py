"""Fast actual Linux namespace/process-permission regression; hosted CI only.
No mounts, production accounts, database, credentials or owner daemon access.
"""
import json
import os
import shlex
import socket
import subprocess
import time
import uuid
import serrian_prebuilt_update as updater


def main():
    assert os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted" and os.environ.get("SERRIAN_A5_OWNED_DOCKER")=="1"
    name="serrian-owned-socket-"+uuid.uuid4().hex
    def docker(*args,**kwargs):
        result=subprocess.run(["docker",*args],capture_output=True)
        if result.returncode and not kwargs.get("allow_failure"):
            raise AssertionError("Owned socket fixture Docker operation failed: "+args[0])
        return result
    with socket.socket() as listener:
        listener.bind(("127.0.0.1",0));listener.listen();port=listener.getsockname()[1]
        # A root supervisor and separate node-user client share one container.
        # Reading root FDs as node must not be necessary to identify node's socket.
        child="const n=require('node:net').connect("+str(port)+",'127.0.0.1',()=>console.log(JSON.stringify({childPort:n.localPort})));"
        supervisor="const {spawn}=require('node:child_process'),net=require('node:net');const n=net.connect("+str(port)+",'127.0.0.1',()=>console.log(JSON.stringify({rootPort:n.localPort})));spawn('su',['-s','/bin/sh','node','-c',"+json.dumps("exec node -e "+shlex.quote(child))+"],{stdio:'inherit'});"
        docker("run","-d","--name",name,"--label","serrian.socket-owned="+name,"--network","host","--read-only","--memory","128m","--user","0","node:22-bookworm-slim","node","-e",supervisor)
        try:
            ports={}
            for _ in range(100):
                for line in docker("logs",name).stdout.decode().splitlines():
                    try:ports.update(json.loads(line))
                    except ValueError:pass
                if "rootPort" in ports and "childPort" in ports:break
                time.sleep(.1)
            assert "rootPort" in ports and "childPort" in ports,"Owned root/node TCP clients were not ready"
            class Operator:
                def docker(self,*args,**kwargs):
                    assert args[:2]==("exec",name)
                    return docker("exec","--user","node",name,*args[2:],**kwargs)
            host={"container":{"Id":name,"State":{"Running":True}},"report":{"database":{"host":"127.0.0.1","port":port}}}
            clients=updater.website_socket_clients(Operator(),host)
            assert clients=={("127.0.0.1",ports["childPort"])},"Foreign root client received a website socket exception"
            print("PASS actual Linux container: node-owned socket identified without reading root supervisor FDs; root connection receives no writer exception",flush=True)
        finally:
            assert json.loads(docker("inspect",name).stdout)[0]["Config"]["Labels"]["serrian.socket-owned"]==name
            docker("rm","--force",name)


if __name__=="__main__":main()
