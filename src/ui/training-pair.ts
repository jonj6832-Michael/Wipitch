import { prepareTrainingPairData, type TrainingPair } from '../training/recorder';
import { renderTrainingPreview } from '../view/training-preview';

/** UI 向訓練功能層取得資料，再要求 View 產生預覽圖。 */
export async function prepareTrainingPair(
	input: Parameters<typeof prepareTrainingPairData>[0],
): Promise<TrainingPair> {
	const { preview, ...data } = await prepareTrainingPairData(input);
	return {
		...data,
		overlayPng: renderTrainingPreview(preview.before, preview.after, preview.layout, preview.key),
	};
}
