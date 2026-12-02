export const getBreadcrumbs = async (currentDirId, userId) => {
  const breadcrumbs = [];

  while (currentDirId !== null) {
    const currentDir = await Directory.findOne({ userId, _id: currentDirId }).select(
      "name parentDirId",
    );

    if (!currentDir) throw new Error("Directory not found!");
    breadcrumbs.push(currentDir);

    currentDirId = currentDir.parentDirId;
  }

  return breadcrumbs.reverse();
};

console.log(await getBreadcrumbs("6b0fef02361baea5837235ea", "6b0d69ccfdefe201ba067daa"));
