<template>
  <el-dialog
    title="选择目录"
    :visible.sync="visible"
    :width="width"
    :top="top"
    :close-on-click-modal="false"
    @close="handleClose"
  >
    <el-tree
      ref="treeRef"
      :data="treeData"
      :props="treeProps"
      :expand-on-click-node="false"
      :default-expand-level="defaultExpandLevel"
      node-key="path"
      @node-click="handleNodeClick"
      class="directory-tree"
    >
      <template #default="{ node }">
        <span class="tree-node-content">
          <el-icon v-if="node.children && node.children.length">
            <Folder />
          </el-icon>
          <el-icon v-else>
            <FolderOpened />
            <!-- 修正为 FolderOpened -->
          </el-icon>
          <span class="node-label">{{ node.label }}</span>
        </span>
      </template>
    </el-tree>
  </el-dialog>
</template>

<script lang="ts">
import { defineComponent, ref, PropType } from "vue";
import { Folder, FolderOpened } from "@element-plus/icons-vue"; // 修正导入名称

export interface DirectoryNode {
  path: string;
  name: string;
  children?: DirectoryNode[];
}

export default defineComponent({
  name: "DirectoryTree",
  components: { Folder, FolderOpened }, // 注册修正后的图标
  props: {
    visible: {
      type: Boolean,
      default: false,
      required: true,
    },
    treeData: {
      type: Array as PropType<DirectoryNode[]>,
      default: () => [],
      required: true,
    },
    width: {
      type: String,
      default: "500px",
    },
    top: {
      type: String,
      default: "10%",
    },
    treeProps: {
      type: Object,
      default: () => ({
        children: "children",
        label: "name",
      }),
    },
    defaultExpandLevel: {
      type: Number,
      default: 1,
    },
  },
  emits: ["node-select", "close"],
  setup(props, { emit }) {
    const treeRef = ref<any>(null);

    const handleNodeClick = (node: DirectoryNode) => {
      emit("node-select", node);
    };

    const handleClose = () => {
      emit("close");
    };

    return {
      treeRef,
      handleNodeClick,
      handleClose,
    };
  },
});
</script>

<style scoped>
.directory-tree {
  max-height: 400px;
  overflow-y: auto;
  padding: 10px 0;
}

.tree-node-content {
  display: flex;
  align-items: center;
  gap: 8px;
}

.node-label {
  line-height: 24px;
}

.directory-tree::-webkit-scrollbar {
  width: 6px;
}

.directory-tree::-webkit-scrollbar-thumb {
  background-color: #ddd;
  border-radius: 3px;
}
</style>
