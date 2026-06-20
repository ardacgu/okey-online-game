export async function submitRoomRequestWithProfileSave<T>(options: Readonly<{
  requestRoom: () => Promise<T>;
  saveProfile: () => Promise<boolean>;
  onProfileFailure: () => void;
}>): Promise<T> {
  const room = await options.requestRoom();

  void options.saveProfile().then(
    (wasSaved) => {
      if (!wasSaved) {
        options.onProfileFailure();
      }
    },
    () => options.onProfileFailure(),
  );

  return room;
}
