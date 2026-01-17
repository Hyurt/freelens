/**
 * Copyright (c) Freelens Authors. All rights reserved.
 * Copyright (c) OpenLens Authors. All rights reserved.
 * Licensed under MIT License. See LICENSE in root directory for more information.
 */

import { Pod } from "@freelensapp/kube-object";
import { withInjectables } from "@ogre-tools/injectable-react";
import os from "os";
import React from "react";
import { v4 as uuidv4 } from "uuid";
import { App } from "../../../extensions/common-api";
import createTerminalTabInjectable from "../dock/terminal/create-terminal-tab.injectable";
import sendCommandInjectable, { type SendCommand } from "../dock/terminal/send-command.injectable";
import hideDetailsInjectable, { type HideDetails } from "../kube-detail-params/hide-details.injectable";
import hostedClusterInjectable from "../../cluster-frame-context/hosted-cluster.injectable";
import PodMenuItem from "./pod-menu-item";

import type { Container, EphemeralContainer } from "@freelensapp/kube-object";

import type { DockTabCreateSpecific } from "../dock/dock/store";

export interface PodShellMenuProps {
  object: any;
  toolbar: boolean;
}

interface Dependencies {
  createTerminalTab: (tabParams: DockTabCreateSpecific) => void;
  sendCommand: SendCommand;
  hideDetails: HideDetails;
  hostedCluster: ReturnType<typeof hostedClusterInjectable.instantiate>;
}

const NonInjectablePodShellMenu: React.FC<PodShellMenuProps & Dependencies> = (props) => {
  const { object, toolbar, createTerminalTab, sendCommand, hideDetails, hostedCluster } = props;

  if (!object) return null;
  let pod: Pod;

  try {
    pod = new Pod(object);
  } catch (ex) {
    console.log(ex);

    return null;
  }

  const containers = pod.getRunningContainersWithType();
  const statuses = pod.getContainerStatuses();

  const execShell = async (container: Container | EphemeralContainer) => {
    const containerName = container.name;
    const kubectlPath = App.Preferences.getKubectlPath() || "kubectl";
    
    // Build command parts with kubeconfig and context
    const commandParts = [kubectlPath];
    
    // Add kubeconfig and context if cluster is available
    if (hostedCluster) {
      const kubeConfigPath = hostedCluster.kubeConfigPath.get();
      if (kubeConfigPath) {
        commandParts.push("--kubeconfig", kubeConfigPath);
      }
      
      const contextName = hostedCluster.contextName.get();
      if (contextName) {
        commandParts.push("--context", contextName);
      }
    }
    
    // Add exec command and options
    commandParts.push("exec", "-i", "-t", "-n", pod.getNs(), pod.getName());

    if (os.platform() !== "win32") {
      commandParts.unshift("exec");
    }

    if (containerName) {
      commandParts.push("-c", containerName);
    }

    commandParts.push("--");

    if (pod.getSelectedNodeOs() === "windows") {
      commandParts.push("powershell");
    } else {
      commandParts.push('sh -c "clear; (bash || ash || sh)"');
    }

    const shellId = uuidv4();

    createTerminalTab({
      title: `Pod: ${pod.getName()} (namespace: ${pod.getNs()})`,
      id: shellId,
    });

    sendCommand(commandParts.join(" "), {
      enter: true,
      tabId: shellId,
    }).then(hideDetails);
  };

  return (
    <PodMenuItem
      svg="ssh"
      title="Shell"
      tooltip="Pod Shell"
      toolbar={toolbar}
      containers={containers}
      statuses={statuses}
      onMenuItemClick={execShell}
    />
  );
};

export const PodShellMenu = withInjectables<Dependencies, PodShellMenuProps>(NonInjectablePodShellMenu, {
  getProps: (di, props) => ({
    ...props,
    createTerminalTab: di.inject(createTerminalTabInjectable),
    sendCommand: di.inject(sendCommandInjectable),
    hideDetails: di.inject(hideDetailsInjectable),
    hostedCluster: di.inject(hostedClusterInjectable),
  }),
});
